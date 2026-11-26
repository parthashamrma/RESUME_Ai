import asyncio
import copy
import io
import json
import os
import re
import time
import zipfile
import xml.etree.ElementTree as ET
from collections import OrderedDict, defaultdict
from hashlib import sha256
from typing import Any, Optional

import httpx
import PyPDF2
from dotenv import load_dotenv
from fastapi import APIRouter, Depends, FastAPI, File, Form, Header, HTTPException, Request, Response, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from mangum import Mangum
from openai import AsyncOpenAI

# ------------------------------------------------------------------------------
# 1. Environment & Secrets Initialization
# ------------------------------------------------------------------------------
dotenv_path = os.path.join(os.path.dirname(__file__), ".env")
if os.path.exists(dotenv_path):
    load_dotenv(dotenv_path, override=True)
else:
    load_dotenv(override=True)

NVIDIA_BASE_URL = os.getenv("NVIDIA_BASE_URL", "https://integrate.api.nvidia.com/v1")
NVIDIA_API_KEY = os.getenv("NVIDIA_API_KEY", "")
NVIDIA_MODEL = os.getenv("NVIDIA_MODEL", "poolside/laguna-xs-2.1")
FAST_MODEL = os.getenv("FAST_MODEL", "nvidia/nemotron-3-nano-omni-30b-a3b-reasoning")
FALLBACK_MODELS = [
    "nvidia/nemotron-3-nano-omni-30b-a3b-reasoning",
    "poolside/laguna-xs-2.1",
    "nvidia/nemotron-3.5-lightning-30b-a3b",
    "nvidia/nemotron-3.5-bolt-e4b",
]
DEGRADED_NIM_MODELS = {
    "minimaxai/minimax-m3.1-flash",
    "moonshotai/kimi-k3.1-pro",
    "mistralai/mistral-large-4-1t-a52b",
}

SUPABASE_URL = os.getenv("SUPABASE_URL", "")
SUPABASE_ANON_KEY = os.getenv("SUPABASE_ANON_KEY", "")
SUPABASE_SERVICE_ROLE_KEY = os.getenv("SUPABASE_SERVICE_ROLE_KEY", "")

ALLOWED_ORIGINS_RAW = os.getenv(
    "ALLOWED_ORIGINS",
    "http://localhost:5173,http://127.0.0.1:5173,http://localhost:5174,http://127.0.0.1:5174,http://localhost:3000,http://127.0.0.1:3000",
)
ALLOWED_ORIGINS = [origin.strip() for origin in ALLOWED_ORIGINS_RAW.split(",") if origin.strip()]

if not NVIDIA_API_KEY:
    print("WARNING: NVIDIA_API_KEY is not configured. Update backend/.env before running analysis.")

# Bounded Limits & Cache Config (aligned with Vercel 4.5MB serverless body ceiling)
MAX_FILE_SIZE = 4 * 1024 * 1024  # 4 Megabytes per resume
MAX_COMPARE_COMBINED_SIZE = 4 * 1024 * 1024  # 4 Megabytes combined across file_a + file_b
MAX_REQUEST_BODY_SIZE = 5 * 1024 * 1024  # Allows 4MB upload payload + form/multipart overhead
MAX_PDF_PAGES = 30
MAX_DOCX_SINGLE_XML_BYTES = 20 * 1024 * 1024
MAX_DOCX_TOTAL_XML_BYTES = 25 * 1024 * 1024
MIN_EXTRACTED_TEXT_CHARS = 50
MAX_CACHE_SIZE = 500
MAX_TOKEN_CACHE_SIZE = 1000
ANALYSIS_PROMPT_VERSION = "v4"


class BoundedLRUCache:
    """Bounded LRU cache returning deep copies to prevent caller mutation."""

    def __init__(self, max_size: int = 500) -> None:
        self.max_size = max_size
        self._store: OrderedDict[str, Any] = OrderedDict()

    def get(self, key: str) -> Optional[Any]:
        if key not in self._store:
            return None
        self._store.move_to_end(key)
        return copy.deepcopy(self._store[key])

    def set(self, key: str, value: Any) -> None:
        if key in self._store:
            self._store.move_to_end(key)
        self._store[key] = copy.deepcopy(value)
        while len(self._store) > self.max_size:
            self._store.popitem(last=False)

    def __len__(self) -> int:
        return len(self._store)


analysis_cache = BoundedLRUCache(max_size=MAX_CACHE_SIZE)
cover_letter_cache = BoundedLRUCache(max_size=MAX_CACHE_SIZE)
resume_check_cache = BoundedLRUCache(max_size=MAX_CACHE_SIZE)

# ------------------------------------------------------------------------------
# 2. Rate Limiting Engine
# ------------------------------------------------------------------------------
class SlidingWindowRateLimiter:
    """In-memory sliding window rate limiter with periodic stale-key cleanup."""

    def __init__(self, max_tracked_keys: int = 2000) -> None:
        self.requests: dict[str, list[float]] = defaultdict(list)
        self.max_tracked_keys = max_tracked_keys

    def check(self, key: str, max_requests: int, window_seconds: int) -> tuple[bool, int]:
        now = time.time()
        window_start = now - window_seconds

        self.requests[key] = [t for t in self.requests[key] if t > window_start]

        if len(self.requests) > self.max_tracked_keys:
            stale_keys = [
                k for k, timestamps in self.requests.items()
                if not timestamps or timestamps[-1] <= window_start
            ]
            for stale_k in stale_keys:
                self.requests.pop(stale_k, None)

        if len(self.requests[key]) >= max_requests:
            oldest = self.requests[key][0]
            retry_after = max(1, int(oldest + window_seconds - now))
            return False, retry_after

        self.requests[key].append(now)
        return True, 0

    def refund(self, key: str) -> None:
        """Refund the latest request timestamp if an upstream provider outage occurred."""
        if key in self.requests and self.requests[key]:
            self.requests[key].pop()


rate_limiter = SlidingWindowRateLimiter()

# ------------------------------------------------------------------------------
# 3. Supabase Auth Verification (Hashed & Bounded Token Cache)
# ------------------------------------------------------------------------------
token_cache: OrderedDict[str, tuple[dict[str, Any], float]] = OrderedDict()


def _hash_token(token: str) -> str:
    return sha256(token.encode("utf-8", errors="ignore")).hexdigest()


def invalidate_cached_token(token: Optional[str]) -> None:
    if not token:
        return
    token_cache.pop(_hash_token(token), None)


async def verify_supabase_token(token: str) -> Optional[dict[str, Any]]:
    if not SUPABASE_URL or not token:
        return None

    now = time.time()
    token_key = _hash_token(token)
    if token_key in token_cache:
        user_info, expires_at = token_cache[token_key]
        if now < expires_at:
            token_cache.move_to_end(token_key)
            return user_info
        token_cache.pop(token_key, None)

    for _attempt in range(2):
        try:
            async with httpx.AsyncClient(timeout=httpx.Timeout(12.0, connect=10.0)) as http:
                headers = {
                    "Authorization": f"Bearer {token}",
                    "apikey": SUPABASE_ANON_KEY or SUPABASE_SERVICE_ROLE_KEY,
                }
                res = await http.get(f"{SUPABASE_URL.rstrip('/')}/auth/v1/user", headers=headers)
                if res.status_code == 200:
                    user_info = res.json()
                    token_cache[token_key] = (user_info, now + 60.0)
                    token_cache.move_to_end(token_key)
                    while len(token_cache) > MAX_TOKEN_CACHE_SIZE:
                        token_cache.popitem(last=False)
                    return user_info
                if res.status_code in (401, 403):
                    return None
        except httpx.RequestError:
            continue
        except Exception:
            break
    return None


async def get_current_user_optional(authorization: Optional[str] = Header(None)) -> Optional[dict[str, Any]]:
    if not authorization or not authorization.startswith("Bearer "):
        return None
    token = authorization.split("Bearer ", 1)[1].strip()
    return await verify_supabase_token(token)


async def get_current_user_required(authorization: Optional[str] = Header(None)) -> dict[str, Any]:
    user = await get_current_user_optional(authorization)
    if not user:
        raise HTTPException(
            status_code=401,
            detail="Authentication required. Please log in to perform this action.",
        )
    return user


def get_client_ip(request: Request) -> str:
    cf_ip = request.headers.get("cf-connecting-ip")
    if cf_ip:
        return cf_ip.strip()
    real_ip = request.headers.get("x-real-ip")
    if real_ip:
        return real_ip.strip()
    forwarded = request.headers.get("x-forwarded-for")
    if forwarded:
        return forwarded.split(",")[0].strip()
    return request.client.host if request.client else "127.0.0.1"


# ------------------------------------------------------------------------------
# 4. App Initialization, Body Size Guard & Security Headers Middleware
# ------------------------------------------------------------------------------
app = FastAPI(title="AI Resume Analyzer API", version="3.0.1")

app.add_middleware(
    CORSMiddleware,
    allow_origins=ALLOWED_ORIGINS,
    allow_credentials=True,
    allow_methods=["GET", "POST", "PUT", "DELETE", "OPTIONS"],
    allow_headers=["*"],
    expose_headers=["Retry-After"],
)


@app.middleware("http")
async def security_and_size_middleware(request: Request, call_next):
    content_length = request.headers.get("content-length")
    if content_length:
        try:
            if int(content_length) > MAX_REQUEST_BODY_SIZE:
                return JSONResponse(
                    status_code=413,
                    content={
                        "error": "Request payload exceeds maximum allowed size.",
                        "code": "FILE_TOO_LARGE",
                    },
                )
        except ValueError:
            return JSONResponse(
                status_code=400,
                content={"error": "Invalid Content-Length header.", "code": "BAD_REQUEST"},
            )

    response: Response = await call_next(request)
    response.headers["X-Frame-Options"] = "DENY"
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["Referrer-Policy"] = "strict-origin-when-cross-origin"
    response.headers["X-XSS-Protection"] = "1; mode=block"
    if not request.url.path.startswith(("/docs", "/redoc", "/openapi.json")):
        response.headers["Content-Security-Policy"] = (
            "default-src 'self'; frame-ancestors 'none'; object-src 'none';"
        )
    return response


@app.exception_handler(HTTPException)
async def custom_http_exception_handler(request: Request, exc: HTTPException):
    headers = getattr(exc, "headers", None) or {}

    if isinstance(exc.detail, dict):
        error_msg = exc.detail.get("error", "An error occurred.")
        error_code = exc.detail.get("code", "ERROR")
    else:
        error_msg = str(exc.detail)
        code_map = {
            400: "BAD_REQUEST",
            401: "UNAUTHORIZED",
            403: "FORBIDDEN",
            404: "NOT_FOUND",
            413: "FILE_TOO_LARGE",
            415: "UNSUPPORTED_MEDIA_TYPE",
            422: "NOT_A_RESUME",
            429: "RATE_LIMIT_EXCEEDED",
            500: "INTERNAL_SERVER_ERROR",
            502: "AI_PROVIDER_ERROR",
        }
        error_code = code_map.get(exc.status_code, "ERROR")

    return JSONResponse(
        status_code=exc.status_code,
        content={"error": error_msg, "code": error_code},
        headers=headers,
    )


# ------------------------------------------------------------------------------
# 5. File Validation & Document Parsing (PDF & DOCX with Table/Header Support)
# ------------------------------------------------------------------------------
def sanitize_filename(filename: str) -> str:
    base = os.path.basename(filename).strip()
    sanitized = re.sub(r"[\x00-\x1f\x7f]", "", base)
    sanitized = re.sub(r"[^\w\s.\-()]", "", sanitized)
    return sanitized[:255] or "resume.pdf"


async def read_upload_bounded(file: UploadFile, max_bytes: int = MAX_FILE_SIZE) -> bytes:
    """Stream upload in 64KB chunks so oversized chunked payloads cannot exhaust memory."""
    chunks: list[bytes] = []
    total = 0
    chunk_size = 64 * 1024
    while True:
        chunk = await file.read(chunk_size)
        if not chunk:
            break
        total += len(chunk)
        if total > max_bytes:
            raise HTTPException(
                status_code=413,
                detail={"error": "File size exceeds 4MB limit.", "code": "FILE_TOO_LARGE"},
            )
        chunks.append(chunk)
    return b"".join(chunks)


def _extract_docx_xml_text(xml_bytes: bytes) -> str:
    """Extract paragraphs and preserve table rows cleanly from WordprocessingML XML."""
    tree = ET.fromstring(xml_bytes)
    ns = "{http://schemas.openxmlformats.org/wordprocessingml/2006/main}"
    blocks: list[str] = []

    def paragraph_text(p_elem: ET.Element) -> str:
        parts: list[str] = []
        for elem in p_elem.iter():
            if elem.tag == f"{ns}t" and elem.text:
                parts.append(elem.text)
            elif elem.tag == f"{ns}tab":
                parts.append(" ")
            elif elem.tag == f"{ns}br":
                parts.append("\n")
        return "".join(parts).strip()

    body = tree.find(f"{ns}body")
    roots = list(body) if body is not None else list(tree)

    for child in roots:
        if child.tag == f"{ns}p":
            txt = paragraph_text(child)
            if txt:
                blocks.append(txt)
        elif child.tag == f"{ns}tbl":
            for row in child.findall(f".//{ns}tr"):
                cell_texts: list[str] = []
                for cell in row.findall(f"{ns}tc"):
                    p_texts = [paragraph_text(p) for p in cell.findall(f"{ns}p")]
                    joined = " ".join(t for t in p_texts if t)
                    if joined:
                        cell_texts.append(joined)
                if cell_texts:
                    blocks.append(" | ".join(cell_texts))
        else:
            for p in child.iter(f"{ns}p"):
                txt = paragraph_text(p)
                if txt:
                    blocks.append(txt)

    return "\n".join(blocks).strip()


def validate_and_extract_text(file_bytes: bytes, filename: str) -> tuple[str, str]:
    if len(file_bytes) > MAX_FILE_SIZE:
        raise HTTPException(
            status_code=413,
            detail={"error": "File size exceeds 5MB limit.", "code": "FILE_TOO_LARGE"},
        )

    # 1. PDF File Signature (allow %PDF- within first 1024 bytes per PDF spec)
    pdf_offset = file_bytes[:1024].find(b"%PDF")
    if pdf_offset != -1:
        mime_type = "application/pdf"
        try:
            pdf_reader = PyPDF2.PdfReader(io.BytesIO(file_bytes[pdf_offset:]), strict=False)
            if pdf_reader.is_encrypted:
                try:
                    decrypt_result = pdf_reader.decrypt("")
                    if decrypt_result == 0:
                        raise HTTPException(
                            status_code=400,
                            detail={
                                "error": "This PDF is password-protected. Please upload an unlocked PDF.",
                                "code": "ENCRYPTED_PDF",
                            },
                        )
                except HTTPException:
                    raise
                except Exception:
                    raise HTTPException(
                        status_code=400,
                        detail={
                            "error": "This PDF is password-protected or encrypted. Please upload an unlocked PDF.",
                            "code": "ENCRYPTED_PDF",
                        },
                    )

            extracted_pages: list[str] = []
            for page in pdf_reader.pages[:MAX_PDF_PAGES]:
                try:
                    page_text = page.extract_text()
                    if page_text and page_text.strip():
                        extracted_pages.append(page_text.strip())
                except Exception:
                    continue

            text = "\n\n".join(extracted_pages).strip()
            if len(re.sub(r"\s+", "", text)) < MIN_EXTRACTED_TEXT_CHARS:
                raise HTTPException(
                    status_code=400,
                    detail={
                        "error": "Could not extract enough text from PDF. The document may be scanned as an image or nearly empty.",
                        "code": "EMPTY_OR_SCANNED_PDF",
                    },
                )
            return text, mime_type
        except HTTPException:
            raise
        except Exception as exc:
            raise HTTPException(
                status_code=400,
                detail={"error": f"Corrupted or invalid PDF file: {exc}", "code": "CORRUPTED_FILE"},
            )

    # 2. DOCX File Signature & Extraction (Zip format containing word/document.xml)
    elif file_bytes.startswith(b"PK\x03\x04"):
        mime_type = "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
        try:
            with zipfile.ZipFile(io.BytesIO(file_bytes)) as z:
                names = set(z.namelist())
                if "word/document.xml" not in names:
                    raise HTTPException(
                        status_code=415,
                        detail={
                            "error": "File is a ZIP archive but not a valid Word (.docx) document.",
                            "code": "INVALID_DOCX",
                        },
                    )

                xml_targets = sorted(
                    n for n in names
                    if n == "word/document.xml"
                    or re.fullmatch(r"word/(?:header|footer)\d*\.xml", n)
                )

                total_xml_bytes = 0
                for target in xml_targets:
                    info = z.getinfo(target)
                    if info.file_size > MAX_DOCX_SINGLE_XML_BYTES:
                        raise HTTPException(
                            status_code=413,
                            detail={"error": "DOCX XML content exceeds safety limits.", "code": "FILE_TOO_LARGE"},
                        )
                    total_xml_bytes += info.file_size
                if total_xml_bytes > MAX_DOCX_TOTAL_XML_BYTES:
                    raise HTTPException(
                        status_code=413,
                        detail={"error": "DOCX decompressed size exceeds safety limits.", "code": "FILE_TOO_LARGE"},
                    )

                sections: list[str] = []
                ordered_targets = (
                    [t for t in xml_targets if t.startswith("word/header")]
                    + ["word/document.xml"]
                    + [t for t in xml_targets if t.startswith("word/footer")]
                )
                actual_read_total = 0
                for target in ordered_targets:
                    with z.open(target) as xml_stream:
                        xml_data = xml_stream.read(MAX_DOCX_SINGLE_XML_BYTES + 1)
                    if len(xml_data) > MAX_DOCX_SINGLE_XML_BYTES:
                        raise HTTPException(
                            status_code=413,
                            detail={"error": "DOCX XML content exceeds safety limits.", "code": "FILE_TOO_LARGE"},
                        )
                    actual_read_total += len(xml_data)
                    if actual_read_total > MAX_DOCX_TOTAL_XML_BYTES:
                        raise HTTPException(
                            status_code=413,
                            detail={"error": "DOCX decompressed size exceeds safety limits.", "code": "FILE_TOO_LARGE"},
                        )
                    extracted_part = _extract_docx_xml_text(xml_data)
                    if extracted_part:
                        sections.append(extracted_part)

            text = "\n\n".join(sections).strip()
            if len(re.sub(r"\s+", "", text)) < MIN_EXTRACTED_TEXT_CHARS:
                raise HTTPException(
                    status_code=400,
                    detail={"error": "The Word document contains too little readable text.", "code": "EMPTY_DOCUMENT"},
                )
            return text, mime_type
        except HTTPException:
            raise
        except Exception as exc:
            raise HTTPException(
                status_code=400,
                detail={"error": f"Corrupted or invalid DOCX file: {exc}", "code": "CORRUPTED_FILE"},
            )

    # 3. Legacy .doc OLE2 signature detection for friendly error
    elif file_bytes.startswith(b"\xd0\xcf\x11\xe0\xa1\xb1\x1a\xe1"):
        raise HTTPException(
            status_code=415,
            detail={
                "error": "Legacy .doc format is not supported. Please save your resume as .docx or .pdf and try again.",
                "code": "LEGACY_DOC_UNSUPPORTED",
            },
        )

    else:
        raise HTTPException(
            status_code=415,
            detail={
                "error": "Invalid file format or signature. Only valid PDF and DOCX files are allowed.",
                "code": "INVALID_FILE_SIGNATURE",
            },
        )


# ------------------------------------------------------------------------------
# 6. Deterministic ATS Telemetry & Text Normalization
# ------------------------------------------------------------------------------
ACTION_VERBS = {
    "accelerated", "achieved", "architected", "automated", "built", "championed",
    "created", "decreased", "delivered", "designed", "developed", "drove",
    "engineered", "enhanced", "established", "executed", "expanded", "generated",
    "implemented", "improved", "increased", "initiated", "launched", "led",
    "managed", "mentored", "migrated", "optimized", "orchestrated", "pioneered",
    "reduced", "refactored", "scaled", "shipped", "spearheaded", "streamlined",
    "transformed",
}


def compute_ats_checks(resume_text: str, filename: str, mime_type: str) -> dict[str, Any]:
    words = re.findall(r"\b\w+\b", resume_text)
    word_count = len(words)
    estimated_pages = max(1.0, round(word_count / 450, 1))

    has_email = bool(re.search(r"[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}", resume_text))
    has_phone = bool(re.search(r"(?:\+?\d[\d\s\-().]{7,}\d)", resume_text))
    has_links = bool(
        re.search(r"(?:https?://|linkedin\.com/in/|github\.com/|gitlab\.com/)", resume_text, re.IGNORECASE)
    )

    quantified_matches = re.findall(
        r"(?:\$\s?\d[\d,.]*(?:\s?[kmbKMB])?|\b\d+(?:\.\d+)?%|\b\d+[kKmMbB]?\+|\b\d+(?:\.\d+)?x\b)",
        resume_text,
    )
    quantified_count = len(quantified_matches)

    lower_words = {w.lower() for w in words}
    action_verb_count = len(lower_words & ACTION_VERBS)

    if word_count < 200:
        length_status = "short"
    elif word_count > 1200:
        length_status = "long"
    else:
        length_status = "ideal"

    lower_text = resume_text.lower()
    sections_detected = [
        section
        for section, pattern in [
            ("Experience", r"\b(?:experience|employment|work history)\b"),
            ("Skills", r"\b(?:skills|technologies|technical stack|competencies)\b"),
            ("Education", r"\b(?:education|university|bachelor|master|degree)\b"),
            ("Projects", r"\b(?:projects|portfolio)\b"),
        ]
        if re.search(pattern, lower_text)
    ]

    return {
        "word_count": word_count,
        "estimated_pages": estimated_pages,
        "length_status": length_status,
        "has_email": has_email,
        "has_phone": has_phone,
        "has_links": has_links,
        "quantified_metrics_count": quantified_count,
        "action_verb_count": action_verb_count,
        "sections_detected": sections_detected,
        "file_format": "PDF" if mime_type == "application/pdf" else "DOCX",
        "file_name": filename,
    }


RESUME_SECTION_PATTERNS = [
    r"\b(?:work\s+experience|professional\s+experience|experience|employment(?:\s+history)?|work\s+history|career\s+history)\b",
    r"\b(?:education|academic\s+background|academics|qualifications)\b",
    r"\b(?:technical\s+skills|core\s+competencies|skills|tech\s+stack|technologies)\b",
    r"\b(?:projects|key\s+projects|personal\s+projects|portfolio)\b",
    r"\b(?:professional\s+summary|career\s+summary|summary|profile|objective|about\s+me)\b",
    r"\b(?:certifications?|licenses?|internships?|publications?|achievements?|awards?|honors?|languages?|coursework)\b",
]

NON_RESUME_DOC_PATTERNS: list[tuple[str, str, int]] = [
    (
        "an invoice or billing receipt",
        r"\b(?:invoice\s*(?:no|number|#)|tax\s+invoice|bill\s+to|ship\s+to|subtotal|grand\s+total|amount\s+due|payment\s+due|unit\s+price|purchase\s+order|gstin)\b",
        2,
    ),
    (
        "a financial or bank statement",
        r"\b(?:bank\s+statement|account\s+statement|opening\s+balance|closing\s+balance|available\s+balance|transaction\s+history|ifsc\s+code|routing\s+number|iban|statement\s+period)\b",
        2,
    ),
    (
        "a travel ticket or boarding pass",
        r"\b(?:boarding\s+pass|passenger\s+name|pnr(?:\s+number)?|e-?ticket|flight\s*(?:no|number)|seat\s*(?:no|number)|departure\s+time|arrival\s+time)\b",
        2,
    ),
    (
        "an academic report, thesis, exam, or study document",
        r"\b(?:minor\s+project|major\s+project|mini\s+project|project\s+report|submitted\s+by|enrollment\s*(?:no|number)|roll\s*(?:no|number)|acknowledgement|problem\s+statement|literature\s+review|table\s+of\s+contents|chapter\s+\d+|bibliography|theorem|office\s+hours|course\s+syllabus|midterm\s+exam|max(?:imum)?\.?\s*marks|question\s*(?:no\.?|#)?\s*1|multiple\s+choice)\b",
        2,
    ),
    (
        "a certificate, marksheet, or academic transcript",
        r"\b(?:this\s+is\s+to\s+certify|certificate\s+of|marksheet|grade\s+card|academic\s+transcript|bonafide|date\s+of\s+issue|subject\s+code|total\s+marks|sgpa|pass\s+status)\b",
        2,
    ),
    (
        "an offer, appointment, or HR employment letter",
        r"\b(?:we\s+are\s+pleased\s+to\s+offer|offer\s+of\s+employment|offer\s+letter|joining\s+date|compensation\s+package|probation\s+period|terms\s+of\s+employment|authorized\s+signatory)\b",
        2,
    ),
    (
        "a legal agreement, tax form, or identity document",
        r"\b(?:whereas|hereinafter|witnesseth|indemnify|governing\s+law|jurisdiction|non-disclosure\s+agreement|tax\s+return|form\s+1040|passport\s*(?:no|number))\b",
        2,
    ),
    (
        "a medical record or prescription",
        r"\b(?:patient\s+name|diagnosis|prescription|dosage|chief\s+complaint|medical\s+record|clinical\s+notes)\b",
        2,
    ),
    (
        "a job description or hiring posting",
        r"\b(?:we\s+are\s+(?:seeking|hiring|looking\s+for)|about\s+the\s+role|job\s+description|what\s+you['’]?ll\s+do|required\s+qualifications|preferred\s+qualifications|equal\s+opportunity\s+employer|salary\s+range|how\s+to\s+apply)\b",
        2,
    ),
]


def assess_resume_document(text: str) -> dict[str, Any]:
    """Deterministically score whether extracted document text represents a resume/CV."""
    lower_text = text.lower()
    words = re.findall(r"\b\w+\b", lower_text)
    word_count = len(words)

    section_hits = sum(1 for pat in RESUME_SECTION_PATTERNS if re.search(pat, lower_text))
    has_email = bool(re.search(r"[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}", text))
    has_phone = bool(re.search(r"(?:\+?\d[\d\s\-().]{7,}\d)", text))
    has_links = bool(
        re.search(r"(?:https?://|linkedin\.com/in/|github\.com/|gitlab\.com/)", text, re.IGNORECASE)
    )
    has_date_range = bool(
        re.search(
            r"(?:(?:19|20)\d{2}\s*[-–—to]+\s*(?:(?:19|20)\d{2}|present|current|ongoing)|(?:jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\.?\s+(?:19|20)\d{2})",
            lower_text,
        )
    )
    has_degree = bool(
        re.search(
            r"\b(?:bachelor|master|ph\.?d|mba|b\.?tech|m\.?tech|b\.?sc|m\.?sc|b\.?e|university|college|cgpa|gpa|diploma)\b",
            lower_text,
        )
    )
    has_role = bool(
        re.search(
            r"\b(?:engineer|developer|programmer|architect|analyst|manager|director|designer|consultant|intern|scientist|researcher|administrator|coordinator|specialist|lead)\b",
            lower_text,
        )
    )
    action_hits = len(set(words) & ACTION_VERBS)

    resume_score = (
        min(section_hits, 4) * 2
        + (2 if has_email else 0)
        + (1 if has_phone else 0)
        + (1 if has_links else 0)
        + (2 if has_date_range else 0)
        + (1 if has_degree else 0)
        + (1 if has_role else 0)
        + (1 if action_hits >= 2 else 0)
    )

    is_cover_letter = (
        bool(
            re.search(
                r"^\s*(?:dear\s+(?:hiring|recruiting|sir|madam|team|mr\.?|ms\.?)|to\s+whom\s+it\s+may\s+concern)",
                lower_text,
            )
        )
        and bool(re.search(r"\b(?:sincerely|yours\s+(?:truly|faithfully|sincerely)|best\s+regards)\b", lower_text))
        and section_hits < 2
    )

    matched_non_resume: list[str] = []
    if is_cover_letter:
        matched_non_resume.append("a cover letter")
    for label, pattern, min_matches in NON_RESUME_DOC_PATTERNS:
        unique_matches = {m.lower() for m in re.findall(pattern, lower_text)}
        if len(unique_matches) >= min_matches:
            matched_non_resume.append(label)

    return {
        "word_count": word_count,
        "resume_score": resume_score,
        "section_hits": section_hits,
        "non_resume_labels": matched_non_resume,
    }


async def _verify_resume_with_ai(text: str) -> Optional[bool]:
    """Use fast AI classification for documents without unmistakable multi-section CV proof."""
    if not NVIDIA_API_KEY:
        return None
    sample = trim_text(text, 2200)
    cache_key = build_cache_key("resume_verify_v2", sample)
    cached = resume_check_cache.get(cache_key)
    if isinstance(cached, dict) and isinstance(cached.get("is_resume"), bool):
        return cached["is_resume"]

    prompt = (
        "Classify whether the following extracted document text is genuinely an individual candidate's Resume / Curriculum Vitae (CV) "
        "(listing career summary, work experience/internships, education, or technical skills) OR a non-resume document.\n"
        "Return is_resume=false for project reports, theses, assignments, certificates, marksheets, offer letters, invoices, receipts, "
        "bank statements, cover letters, job descriptions/postings, textbooks, lecture notes, legal contracts, tickets, or random essays.\n"
        'Return ONLY valid JSON: {"is_resume": true or false, "document_type": "<short label>"}\n\n'
        f"Document excerpt:\n{sample}"
    )
    try:
        raw = await _run_llm_completion(
            system_prompt="You are a strict document classifier. Return valid JSON only.",
            user_prompt=prompt,
            temperature=0.0,
            max_tokens=80,
            require_json=True,
            prefer_fast=True,
        )
        parsed = _extract_json_object(raw) or {}
        if isinstance(parsed.get("is_resume"), bool):
            resume_check_cache.set(cache_key, {"is_resume": parsed["is_resume"]})
            return parsed["is_resume"]
    except Exception:
        return None
    return None


async def ensure_document_is_resume(text: str, filename: str) -> None:
    """Reject non-resume documents before charging rate-limit quota or running ATS scoring."""
    assessment = assess_resume_document(text)
    score = assessment["resume_score"]
    section_hits = assessment["section_hits"]
    word_count = assessment["word_count"]
    non_resume = assessment["non_resume_labels"]

    def _reject(reason: str) -> None:
        raise HTTPException(
            status_code=422,
            detail={
                "error": (
                    f"'{filename}' does not appear to be a valid resume or CV ({reason}). "
                    "Please upload an actual resume in PDF or DOCX format."
                ),
                "code": "NOT_A_RESUME",
            },
        )

    if word_count < 25:
        _reject("document has too little career text to be a resume")

    if non_resume and (score < 8 or section_hits < 2):
        _reject(f"detected {non_resume[0]}")

    if section_hits == 0 and score < 5:
        _reject("missing standard resume sections, contact details, or career history")

    # Fast path only when unmistakable multi-section resume structure exists with zero non-resume flags
    if section_hits >= 2 and score >= 6 and word_count >= 40 and not non_resume:
        return

    # Ambiguous or single-section documents always go through strict AI document verification
    ai_verdict = await _verify_resume_with_ai(text)
    if ai_verdict is False:
        _reject(f"detected {non_resume[0]}" if non_resume else "document content is not a resume/CV")
    elif ai_verdict is True:
        return

    # Offline/fallback guard when AI classifier unavailable
    if non_resume or section_hits < 2 or score < 5:
        _reject(f"detected {non_resume[0]}" if non_resume else "missing clear multi-section resume structure")


def normalize_text_list(value: Any) -> list[str]:
    if isinstance(value, list):
        return [str(item).strip() for item in value if str(item).strip()]
    return []


def normalize_whitespace(text: str) -> str:
    return re.sub(r"\s+", " ", text).strip()


def normalize_preserve_lines(text: str) -> str:
    """Collapse excessive horizontal spaces and blank lines while preserving resume structure."""
    lines = [re.sub(r"[ \t]+", " ", line).strip() for line in text.splitlines()]
    cleaned = "\n".join(lines)
    return re.sub(r"\n{3,}", "\n\n", cleaned).strip()


def dedupe_preserve_order(items: list[str]) -> list[str]:
    seen: set[str] = set()
    unique_items: list[str] = []
    for item in items:
        normalized = normalize_whitespace(item).strip(" -*\t")
        if not normalized:
            continue
        key = normalized.lower()
        if key in seen:
            continue
        seen.add(key)
        unique_items.append(normalized)
    return unique_items


def trim_text(text: str, max_chars: int) -> str:
    normalized = normalize_preserve_lines(text)
    if len(normalized) <= max_chars:
        return normalized
    return normalized[: max_chars - 3].rstrip() + "..."


def build_cache_key(*parts: str) -> str:
    joined = "\n---\n".join(parts).encode("utf-8", errors="ignore")
    return sha256(joined).hexdigest()


def extract_message_text(message_content: Any) -> str:
    if isinstance(message_content, str):
        return message_content.strip()

    if isinstance(message_content, list):
        text_parts: list[str] = []
        for part in message_content:
            if isinstance(part, str):
                cleaned_part = part.strip()
                if cleaned_part:
                    text_parts.append(cleaned_part)
                continue
            if isinstance(part, dict):
                possible_text = part.get("text")
                if isinstance(possible_text, str) and possible_text.strip():
                    text_parts.append(possible_text.strip())
        return "\n".join(text_parts).strip()

    return str(message_content or "").strip()


def _clamp_score(value: Any, fallback: Optional[int]) -> Optional[int]:
    if isinstance(value, bool):
        return fallback
    try:
        if isinstance(value, (int, float)):
            return max(0, min(100, int(round(float(value)))))
        if isinstance(value, str):
            match = re.search(r"(-?\d+(?:\.\d+)?)", value.strip())
            if match:
                return max(0, min(100, int(round(float(match.group(1))))))
    except (TypeError, ValueError):
        return fallback
    return fallback


def _normalize_rewrites(value: Any) -> list[dict[str, str]]:
    if not isinstance(value, list):
        return []
    rewrites: list[dict[str, str]] = []
    for item in value[:4]:
        if isinstance(item, dict):
            before = str(item.get("before", "")).strip()
            after = str(item.get("after", "")).strip()
            section = str(item.get("section", "Experience")).strip() or "Experience"
            reason = str(item.get("reason", "")).strip()
            if after:
                rewrites.append({
                    "section": section[:60],
                    "before": before[:260],
                    "after": after[:320],
                    "reason": reason[:200],
                })
    return rewrites


def _normalize_interview_questions(value: Any) -> list[dict[str, str]]:
    if not isinstance(value, list):
        return []
    questions: list[dict[str, str]] = []
    for item in value[:5]:
        if isinstance(item, dict):
            q = str(item.get("question", "")).strip()
            focus = str(item.get("focus", "Role Fit")).strip() or "Role Fit"
            tip = str(item.get("tip", "")).strip()
            if q:
                questions.append({
                    "question": q[:280],
                    "focus": focus[:80],
                    "tip": tip[:280],
                })
        elif isinstance(item, str) and item.strip():
            questions.append({
                "question": item.strip()[:280],
                "focus": "Role Fit",
                "tip": "Support your answer with a quantified STAR example.",
            })
    return questions


def _extract_json_object(raw_text: str) -> Optional[dict[str, Any]]:
    text = raw_text.strip()
    if text.startswith("```"):
        text = re.sub(r"^```(?:json)?\s*", "", text)
        text = re.sub(r"\s*```$", "", text)
        text = text.strip()

    start_idx = text.find("{")
    if start_idx == -1:
        return None

    brace_count = 0
    end_idx = start_idx
    in_string = False
    escape_next = False
    for i, char in enumerate(text[start_idx:]):
        if escape_next:
            escape_next = False
            continue
        if char == "\\" and in_string:
            escape_next = True
            continue
        if char == '"':
            in_string = not in_string
            continue
        if in_string:
            continue
        if char == "{":
            brace_count += 1
        elif char == "}":
            brace_count -= 1
            if brace_count == 0:
                end_idx = start_idx + i + 1
                break

    cleaned = text[start_idx:end_idx] if brace_count == 0 else text[start_idx:]
    try:
        parsed = json.loads(cleaned)
        return parsed if isinstance(parsed, dict) else None
    except json.JSONDecodeError:
        cleaned = re.sub(r",(\s*[}\]])", r"\1", cleaned)
        try:
            parsed = json.loads(cleaned)
            return parsed if isinstance(parsed, dict) else None
        except json.JSONDecodeError:
            return None


def _term_in_text(term: str, haystack: str) -> bool:
    """Case-insensitive phrase/token verification handling punctuation tokens (C++, Node.js, REST APIs)."""
    cleaned = term.strip().lower()
    if not cleaned or not haystack:
        return False
    lower_hay = haystack.lower()
    pattern = rf"(?<![a-z0-9_]){re.escape(cleaned)}(?![a-z0-9_])"
    if re.search(pattern, lower_hay):
        return True
    tokens = [t for t in re.findall(r"[a-z0-9+#.]{2,}", cleaned) if t not in {"and", "the", "with", "for"}]
    if len(tokens) >= 2:
        matched_tokens = sum(
            1 for tok in tokens if re.search(rf"(?<![a-z0-9_]){re.escape(tok)}(?![a-z0-9_])", lower_hay)
        )
        return matched_tokens >= len(tokens)
    return False


def ground_and_calibrate_analysis(
    result: dict[str, Any],
    resume_text: str,
    job_description: str,
) -> dict[str, Any]:
    """Verify keywords against real resume/JD text and align ats_score with category breakdown."""
    raw_matched = list(result.get("matched_keywords") or [])
    raw_missing = list(result.get("missing_keywords") or [])

    grounded_matched: list[str] = []
    for kw in raw_matched:
        if _term_in_text(kw, resume_text) and _term_in_text(kw, job_description):
            grounded_matched.append(kw)

    matched_keys = {k.lower() for k in grounded_matched}
    grounded_missing: list[str] = []
    for kw in raw_missing:
        in_resume = _term_in_text(kw, resume_text)
        in_jd = _term_in_text(kw, job_description)
        if in_resume:
            if in_jd and kw.lower() not in matched_keys:
                grounded_matched.append(kw)
                matched_keys.add(kw.lower())
            continue
        if kw.lower() not in matched_keys:
            grounded_missing.append(kw)

    result["matched_keywords"] = grounded_matched[:10]
    result["missing_keywords"] = grounded_missing[:8]

    bd = result.get("score_breakdown") or {}
    kw_s = bd.get("keyword_match", result["ats_score"])
    exp_s = bd.get("experience_relevance", result["ats_score"])
    sk_s = bd.get("skills_alignment", result["ats_score"])
    fmt_s = bd.get("formatting_impact", result["ats_score"])
    weighted = round(0.35 * kw_s + 0.30 * exp_s + 0.25 * sk_s + 0.10 * fmt_s)

    ats_score = result["ats_score"]
    if not grounded_matched and kw_s <= 15 and exp_s <= 20 and ats_score > 30:
        ats_score = weighted
    elif abs(ats_score - weighted) > 15:
        ats_score = round(0.35 * ats_score + 0.65 * weighted)

    result["ats_score"] = max(0, min(100, ats_score))
    return result


def clean_model_json(raw_text: str, reject_invalid_resume: bool = False) -> dict[str, Any]:
    parsed = _extract_json_object(raw_text)
    if parsed is None:
        return {
            "ats_score": 50,
            "job_title_detected": "Target Role",
            "summary": "Analysis completed.",
            "score_breakdown": {
                "keyword_match": 50,
                "experience_relevance": 50,
                "skills_alignment": 50,
                "formatting_impact": 55,
            },
            "matched_keywords": [],
            "strengths": ["General alignment with role requirements."],
            "missing_keywords": ["Specific tools and certifications."],
            "improvement_tips": ["Impact Metrics: Add quantified achievements to role descriptions."],
            "rewrite_suggestions": [],
            "interview_questions": [],
        }

    if reject_invalid_resume and parsed.get("is_valid_resume") is False:
        reason = str(parsed.get("non_resume_reason", "")).strip() or "content does not represent a candidate resume/CV"
        raise HTTPException(
            status_code=422,
            detail={
                "error": f"Uploaded document does not appear to be a valid resume or CV ({reason}). Please upload an actual resume.",
                "code": "NOT_A_RESUME",
            },
        )

    raw_breakdown = parsed.get("score_breakdown")
    if not isinstance(raw_breakdown, dict):
        raw_breakdown = {}

    parsed_ats = _clamp_score(parsed.get("ats_score"), None)
    parsed_bd_vals = [
        _clamp_score(raw_breakdown.get(k), None)
        for k in ("keyword_match", "experience_relevance", "skills_alignment", "formatting_impact")
    ]
    valid_bd_vals = [v for v in parsed_bd_vals if v is not None]
    default_score = (
        parsed_ats
        if parsed_ats is not None
        else (round(sum(valid_bd_vals) / len(valid_bd_vals)) if valid_bd_vals else 50)
    )

    score_breakdown = {
        "keyword_match": parsed_bd_vals[0] if parsed_bd_vals[0] is not None else default_score,
        "experience_relevance": parsed_bd_vals[1] if parsed_bd_vals[1] is not None else default_score,
        "skills_alignment": parsed_bd_vals[2] if parsed_bd_vals[2] is not None else default_score,
        "formatting_impact": parsed_bd_vals[3] if parsed_bd_vals[3] is not None else default_score,
    }

    ats_score = (
        parsed_ats
        if parsed_ats is not None
        else round(
            0.35 * score_breakdown["keyword_match"]
            + 0.30 * score_breakdown["experience_relevance"]
            + 0.25 * score_breakdown["skills_alignment"]
            + 0.10 * score_breakdown["formatting_impact"]
        )
    )

    summary = str(parsed.get("summary", "")).strip()
    if not summary:
        summary = "Resume evaluated against the target position specifications."

    job_title_detected = str(parsed.get("job_title_detected", "")).strip()[:80] or "Target Position"

    return {
        "ats_score": ats_score,
        "job_title_detected": job_title_detected,
        "summary": summary,
        "score_breakdown": score_breakdown,
        "matched_keywords": dedupe_preserve_order(normalize_text_list(parsed.get("matched_keywords")))[:10],
        "strengths": dedupe_preserve_order(normalize_text_list(parsed.get("strengths")))[:5],
        "missing_keywords": dedupe_preserve_order(normalize_text_list(parsed.get("missing_keywords")))[:8],
        "improvement_tips": dedupe_preserve_order(normalize_text_list(parsed.get("improvement_tips")))[:5],
        "rewrite_suggestions": _normalize_rewrites(parsed.get("rewrite_suggestions")),
        "interview_questions": _normalize_interview_questions(parsed.get("interview_questions")),
    }


def build_analysis_prompt(resume_text: str, job_description: str) -> str:
    return f"""Evaluate this uploaded resume strictly against the Target Job Description for ATS compatibility. Return ONLY valid JSON with no markdown wrappers.

First check document validity:
- Set "is_valid_resume" to false ONLY if the uploaded text is NOT a candidate resume/CV (e.g., an invoice, bill, project report, certificate, marksheet, offer letter, book chapter, legal contract, or job posting); set "non_resume_reason" to a short description. Otherwise set "is_valid_resume" to true.

Strict 0-100 Scoring Rubric (ALL score fields MUST be integers from 0 to 100 — never use 0-5 or 0-20 scales):
- 88-100: Exceptional fit — covers >=85% of required stack, seniority/years, and strong quantified achievements.
- 70-87: Good fit — covers core technologies and relevant domain, missing 1-3 secondary skills or depth.
- 45-69: Partial/adjacent fit — related role or partial tool overlap, missing several critical JD requirements.
- 20-44: Weak fit — large skill/experience gap with minimal direct overlap.
- 0-19: Wrong domain — completely unrelated field/profession (e.g., healthcare/sales resume vs. backend engineering JD).

Evidence & Grounding Rules:
- "matched_keywords": ONLY skills/keywords explicitly present in BOTH the Resume AND the Job Description (return [] if none match; never put unrelated resume skills here).
- "missing_keywords": ONLY important JD requirements that are truly ABSENT from the Resume.
- Reference concrete roles, tools, companies, and metrics from THIS candidate's resume in "summary", "strengths", "improvement_tips", and "rewrite_suggestions".

Resume:
{resume_text}

Job Description:
{job_description}

Return valid JSON matching this exact structure (include 2-3 rewrite_suggestions and 3-4 interview_questions):
{{
  "is_valid_resume": true,
  "non_resume_reason": "",
  "ats_score": "<integer 0-100>",
  "job_title_detected": "Target role title",
  "summary": "2 concise sentences citing specific strengths and gaps from this resume.",
  "score_breakdown": {{
    "keyword_match": "<integer 0-100>",
    "experience_relevance": "<integer 0-100>",
    "skills_alignment": "<integer 0-100>",
    "formatting_impact": "<integer 0-100>"
  }},
  "matched_keywords": ["Exact skills found in BOTH Resume and JD"],
  "missing_keywords": ["Important JD skills absent from Resume"],
  "strengths": ["3-5 specific candidate strengths matching the JD with real resume evidence"],
  "improvement_tips": ["3-5 actionable items formatted as 'Topic: Specific action to take'"],
  "rewrite_suggestions": [
    {{
      "section": "Experience or Summary",
      "before": "Actual weak/generic bullet from the resume",
      "after": "Stronger ATS-optimized bullet using action verb + metrics + JD keywords",
      "reason": "Brief explanation why this improves ATS fit"
    }}
  ],
  "interview_questions": [
    {{
      "question": "Targeted technical or behavioral question based on JD & resume gaps",
      "focus": "Short skill/topic label",
      "tip": "How the candidate should frame their answer"
    }}
  ]
}}""".strip()


def _extra_kwargs_for_model(model: str) -> dict[str, Any]:
    """Configure reasoning effort and thinking parameters for NVIDIA models."""
    extra: dict[str, Any] = {}
    lower_name = model.lower()
    if any(k in lower_name for k in ["kimi", "moonshot", "minimax"]):
        extra["reasoning_effort"] = "low"
    if (
        "integrate.api.nvidia.com" in NVIDIA_BASE_URL
        and lower_name.startswith("nvidia/nemotron")
    ):
        extra["chat_template_kwargs"] = {"enable_thinking": False}
    return {"extra_body": extra} if extra else {}


async def _run_llm_completion(
    system_prompt: str,
    user_prompt: str,
    temperature: float = 0.2,
    max_tokens: int = 2500,
    require_json: bool = True,
    prefer_fast: bool = False,
) -> str:
    if not NVIDIA_API_KEY:
        raise HTTPException(
            status_code=500,
            detail={
                "error": "Backend AI key is missing. Set NVIDIA_API_KEY in backend/.env.",
                "code": "API_KEY_MISSING",
            },
        )

    ordered = [FAST_MODEL, NVIDIA_MODEL, *FALLBACK_MODELS] if prefer_fast else [NVIDIA_MODEL, FAST_MODEL, *FALLBACK_MODELS]
    raw_candidates = dedupe_preserve_order(ordered)
    if "integrate.api.nvidia.com" in NVIDIA_BASE_URL:
        preferred = [m for m in raw_candidates if m not in DEGRADED_NIM_MODELS]
        deferred = [m for m in raw_candidates if m in DEGRADED_NIM_MODELS]
        models_to_try = preferred + deferred
    else:
        models_to_try = raw_candidates
    last_error: Optional[Exception] = None

    async with httpx.AsyncClient(timeout=httpx.Timeout(28.0, connect=8.0)) as http_client:
        ai_client = AsyncOpenAI(
            base_url=NVIDIA_BASE_URL,
            api_key=NVIDIA_API_KEY,
            http_client=http_client,
            max_retries=0,  # Switch cleanly across models instead of burning 3x timeout on one model
        )

        for model in models_to_try:
            extra_kwargs = _extra_kwargs_for_model(model)
            for attempt_kwargs in ([extra_kwargs, {}] if extra_kwargs else [{}]):
                try:
                    # Single user prompt provides massive speedup and avoid system-role buffering on NIM
                    messages = (
                        [{"role": "user", "content": f"{system_prompt}\n\n{user_prompt}"}]
                        if any(k in model.lower() for k in ["minimax", "moonshot", "kimi"])
                        else [
                            {"role": "system", "content": system_prompt},
                            {"role": "user", "content": user_prompt},
                        ]
                    )
                    completion = await ai_client.chat.completions.create(
                        model=model,
                        messages=messages,
                        temperature=temperature,
                        top_p=0.95,
                        max_tokens=min(max_tokens, 2500),
                        **attempt_kwargs,
                    )
                    choice = completion.choices[0] if completion.choices else None
                    if not choice:
                        continue

                    # Prefer final content over reasoning_content; ignore reasoning-only cutoffs without JSON
                    content = extract_message_text(choice.message.content)
                    if content:
                        if not require_json or _extract_json_object(content) is not None:
                            return content

                    if hasattr(choice.message, "reasoning_content") and choice.message.reasoning_content:
                        reasoning = extract_message_text(choice.message.reasoning_content)
                        if reasoning and _extract_json_object(reasoning) is not None:
                            return reasoning
                except Exception as exc:
                    last_error = exc
                    # Only retry same model without extra_body if provider rejected extra_body
                    err_str = str(exc).lower()
                    if attempt_kwargs and ("extra" in err_str or "chat_template" in err_str or "400" in err_str):
                        continue
                    break

    raise HTTPException(
        status_code=502,
        detail={"error": f"AI model service unavailable: {last_error}", "code": "AI_PROVIDER_ERROR"},
    )


async def analyze_with_model(resume_text: str, job_description: str) -> dict[str, Any]:
    trimmed_resume = trim_text(resume_text, 8000)
    trimmed_job_description = trim_text(job_description, 4000)
    cache_key = build_cache_key(ANALYSIS_PROMPT_VERSION, trimmed_resume, trimmed_job_description)

    cached_result = analysis_cache.get(cache_key)
    if cached_result:
        return cached_result

    prompt = build_analysis_prompt(trimmed_resume, trimmed_job_description)
    message = await _run_llm_completion(
        system_prompt="You are an ATS resume analyzer. Return strictly valid JSON without markdown wrapping or commentary.",
        user_prompt=prompt,
        temperature=0.2,
        max_tokens=3072,
        require_json=True,
    )
    cleaned_response = clean_model_json(message, reject_invalid_resume=True)
    cleaned_response = ground_and_calibrate_analysis(
        cleaned_response,
        resume_text=trimmed_resume,
        job_description=trimmed_job_description,
    )
    analysis_cache.set(cache_key, cleaned_response)
    return copy.deepcopy(cleaned_response)


async def generate_cover_letter_with_model(
    resume_text: str,
    job_description: str,
    tone: str,
    candidate_name: Optional[str],
) -> dict[str, str]:
    trimmed_resume = trim_text(resume_text, 6000)
    trimmed_jd = trim_text(job_description, 3500)
    normalized_tone = tone.strip().lower()
    if normalized_tone not in {"professional", "enthusiastic", "concise"}:
        normalized_tone = "professional"
    name_clean = (candidate_name or "").strip()[:80]

    cache_key = build_cache_key(
        "cover_letter_v1",
        normalized_tone,
        name_clean,
        trimmed_resume,
        trimmed_jd,
    )
    cached = cover_letter_cache.get(cache_key)
    if cached:
        return cached

    name_instruction = (
        f"Use '{name_clean}' in the sign-off."
        if name_clean
        else "Infer the candidate's name from the resume if clearly present; otherwise use '[Your Name]'."
    )
    tone_guidance = {
        "professional": "Polished, executive, confident, structured in 3-4 clear paragraphs (under 320 words).",
        "enthusiastic": "Warm, motivated, high-energy yet credible, showing strong passion for the mission (under 320 words).",
        "concise": "Ultra-crisp, high-impact, scannable in 20 seconds, under 200 words.",
    }[normalized_tone]

    prompt = f"""Write a tailored cover letter aligning this candidate's real resume achievements with the target job description.
Do NOT invent metrics, employers, or skills not found in the resume.
Tone: {tone_guidance}
{name_instruction}

Resume:
{trimmed_resume}

Job Description:
{trimmed_jd}

Return ONLY valid JSON:
{{"subject_line":"Application for <Role Title>","cover_letter":"Full cover letter text with paragraph breaks (\\n\\n)"}}""".strip()

    raw = await _run_llm_completion(
        system_prompt="You are an expert career coach writing authentic, ATS-aligned cover letters. Return valid JSON only.",
        user_prompt=prompt,
        temperature=0.35,
        max_tokens=2048,
        require_json=True,
    )

    parsed = _extract_json_object(raw) or {}
    cover_letter = str(parsed.get("cover_letter") or raw).strip()
    subject_line = str(parsed.get("subject_line") or "Application for Target Role").strip()[:140]

    result = {
        "subject_line": subject_line,
        "cover_letter": cover_letter,
        "tone": normalized_tone,
    }
    cover_letter_cache.set(cache_key, result)
    return result


# ------------------------------------------------------------------------------
# 7. Core Endpoints
# ------------------------------------------------------------------------------
def _enforce_analysis_rate_limit(request: Request, user: Optional[dict[str, Any]]) -> str:
    client_ip = get_client_ip(request)
    if user:
        user_id = user.get("id", client_ip)
        rate_key = f"user:{user_id}"
        allowed, retry_after = rate_limiter.check(rate_key, max_requests=60, window_seconds=3600)
    else:
        rate_key = f"guest:{client_ip}"
        allowed, retry_after = rate_limiter.check(rate_key, max_requests=15, window_seconds=3600)

    if not allowed:
        raise HTTPException(
            status_code=429,
            detail={
                "error": f"Rate limit reached. Please wait {retry_after} seconds before running another request.",
                "code": "RATE_LIMIT_EXCEEDED",
            },
            headers={"Retry-After": str(retry_after)},
        )
    return rate_key


def _validate_jd(job_description: str) -> str:
    clean_jd = job_description.strip()
    if len(clean_jd) < 20:
        raise HTTPException(
            status_code=400,
            detail={"error": "Job description must be at least 20 characters long.", "code": "JD_TOO_SHORT"},
        )
    if len(clean_jd) > 10000:
        clean_jd = clean_jd[:10000]
    return clean_jd


api_router = APIRouter()


@app.get("/")
@app.get("/api")
async def root() -> dict[str, str]:
    return {"message": "AI Resume Analyzer API v3.0.1 with Auth & Protection is running."}


@api_router.get("/health")
async def health() -> dict[str, Any]:
    return {
        "status": "ok",
        "model": NVIDIA_MODEL,
        "fastModel": FAST_MODEL,
        "providerConfigured": bool(NVIDIA_API_KEY),
        "supabaseConfigured": bool(SUPABASE_URL and SUPABASE_ANON_KEY),
        "cacheEntries": len(analysis_cache),
    }


@api_router.post("/analyze")
async def analyze_resume(
    request: Request,
    file: UploadFile = File(...),
    job_description: str = Form(...),
    user: Optional[dict[str, Any]] = Depends(get_current_user_optional),
) -> dict[str, Any]:
    # Validate inputs BEFORE consuming rate-limit quota
    clean_jd = _validate_jd(job_description)
    file_bytes = await read_upload_bounded(file, MAX_FILE_SIZE)
    if not file_bytes:
        raise HTTPException(
            status_code=400,
            detail={"error": "Uploaded file is empty.", "code": "EMPTY_FILE"},
        )

    safe_filename = sanitize_filename(file.filename or "resume.pdf")
    resume_text, mime_type = validate_and_extract_text(file_bytes, safe_filename)
    await ensure_document_is_resume(resume_text, safe_filename)
    ats_checks = compute_ats_checks(resume_text=resume_text, filename=safe_filename, mime_type=mime_type)

    rate_key = _enforce_analysis_rate_limit(request, user)
    try:
        analysis_result = await analyze_with_model(resume_text=resume_text, job_description=clean_jd)
    except HTTPException as exc:
        if exc.status_code >= 500 or exc.status_code == 422:
            rate_limiter.refund(rate_key)
        raise

    is_guest = user is None
    return {
        **analysis_result,
        "ats_checks": ats_checks,
        "is_guest": is_guest,
        "file_info": {
            "name": safe_filename,
            "size": len(file_bytes),
            "mime_type": mime_type,
        },
    }


@api_router.post("/generate-cover-letter")
async def generate_cover_letter(
    request: Request,
    file: UploadFile = File(...),
    job_description: str = Form(...),
    tone: str = Form("professional"),
    candidate_name: Optional[str] = Form(None),
    user: Optional[dict[str, Any]] = Depends(get_current_user_optional),
) -> dict[str, Any]:
    clean_jd = _validate_jd(job_description)
    file_bytes = await read_upload_bounded(file, MAX_FILE_SIZE)
    if not file_bytes:
        raise HTTPException(
            status_code=400,
            detail={"error": "Uploaded file is empty.", "code": "EMPTY_FILE"},
        )

    safe_filename = sanitize_filename(file.filename or "resume.pdf")
    resume_text, _ = validate_and_extract_text(file_bytes, safe_filename)
    await ensure_document_is_resume(resume_text, safe_filename)

    rate_key = _enforce_analysis_rate_limit(request, user)
    try:
        return await generate_cover_letter_with_model(
            resume_text=resume_text,
            job_description=clean_jd,
            tone=tone,
            candidate_name=candidate_name,
        )
    except HTTPException as exc:
        if exc.status_code >= 500:
            rate_limiter.refund(rate_key)
        raise


@api_router.post("/compare")
async def compare_resumes(
    request: Request,
    file_a: UploadFile = File(...),
    file_b: UploadFile = File(...),
    job_description: str = Form(...),
    user: Optional[dict[str, Any]] = Depends(get_current_user_optional),
) -> dict[str, Any]:
    clean_jd = _validate_jd(job_description)
    bytes_a = await read_upload_bounded(file_a, MAX_FILE_SIZE)
    bytes_b = await read_upload_bounded(file_b, MAX_FILE_SIZE)
    if not bytes_a or not bytes_b:
        raise HTTPException(
            status_code=400,
            detail={"error": "Both resume files must be non-empty.", "code": "EMPTY_FILE"},
        )
    if len(bytes_a) + len(bytes_b) > MAX_COMPARE_COMBINED_SIZE:
        raise HTTPException(
            status_code=413,
            detail={
                "error": "Combined size of both resumes exceeds the 4MB limit.",
                "code": "FILE_TOO_LARGE",
            },
        )

    name_a = sanitize_filename(file_a.filename or "resume_a.pdf")
    name_b = sanitize_filename(file_b.filename or "resume_b.pdf")

    text_a, mime_a = validate_and_extract_text(bytes_a, name_a)
    text_b, mime_b = validate_and_extract_text(bytes_b, name_b)
    await ensure_document_is_resume(text_a, name_a)
    await ensure_document_is_resume(text_b, name_b)

    checks_a = compute_ats_checks(text_a, name_a, mime_a)
    checks_b = compute_ats_checks(text_b, name_b, mime_b)

    rate_key = _enforce_analysis_rate_limit(request, user)
    try:
        res_a, res_b = await asyncio.gather(
            analyze_with_model(text_a, clean_jd),
            analyze_with_model(text_b, clean_jd),
        )
    except HTTPException as exc:
        if exc.status_code >= 500 or exc.status_code == 422:
            rate_limiter.refund(rate_key)
        raise

    score_a = res_a.get("ats_score", 0)
    score_b = res_b.get("ats_score", 0)
    winner = "tie" if score_a == score_b else ("a" if score_a > score_b else "b")

    return {
        "winner": winner,
        "score_delta": abs(score_a - score_b),
        "resume_a": {
            **res_a,
            "ats_checks": checks_a,
            "file_info": {"name": name_a, "size": len(bytes_a), "mime_type": mime_a},
        },
        "resume_b": {
            **res_b,
            "ats_checks": checks_b,
            "file_info": {"name": name_b, "size": len(bytes_b), "mime_type": mime_b},
        },
    }


@api_router.delete("/account")
async def delete_user_account(
    authorization: Optional[str] = Header(None),
    user: dict[str, Any] = Depends(get_current_user_required),
) -> dict[str, Any]:
    """
    Deletes the authenticated user's account and all associated data permanently:
    1. Removes all stored files in bucket 'resumes' under {user_id}/* (paginated)
    2. Deletes records from 'public.resumes'
    3. Deletes user from auth.users using Supabase Admin API
    4. Purges cached verification token
    """
    user_id = user.get("id")
    if not user_id:
        raise HTTPException(status_code=401, detail={"error": "Invalid user token.", "code": "UNAUTHORIZED"})

    if not SUPABASE_SERVICE_ROLE_KEY or not SUPABASE_URL:
        raise HTTPException(
            status_code=500,
            detail={
                "error": "Supabase Service Role Key is not configured on the backend.",
                "code": "SERVER_MISCONFIGURED",
            },
        )

    base_url = SUPABASE_URL.rstrip("/")
    admin_headers = {
        "Authorization": f"Bearer {SUPABASE_SERVICE_ROLE_KEY}",
        "apikey": SUPABASE_SERVICE_ROLE_KEY,
    }

    async with httpx.AsyncClient(timeout=15.0) as http:
        try:
            offset = 0
            while True:
                list_res = await http.post(
                    f"{base_url}/storage/v1/object/list/resumes",
                    headers=admin_headers,
                    json={"prefix": f"{user_id}", "limit": 100, "offset": offset},
                )
                if list_res.status_code != 200:
                    break
                files = list_res.json()
                if not isinstance(files, list) or not files:
                    break
                prefixes = [f"{user_id}/{f['name']}" for f in files if isinstance(f, dict) and f.get("name")]
                if prefixes:
                    await http.delete(
                        f"{base_url}/storage/v1/object/resumes",
                        headers=admin_headers,
                        json={"prefixes": prefixes},
                    )
                if len(files) < 100:
                    break
                offset += 100
        except Exception as exc:
            print(f"Non-fatal warning while purging storage: {exc}")

        try:
            await http.delete(
                f"{base_url}/rest/v1/resumes?user_id=eq.{user_id}",
                headers=admin_headers,
            )
        except Exception:
            pass

        admin_del_res = await http.delete(
            f"{base_url}/auth/v1/admin/users/{user_id}",
            headers=admin_headers,
        )
        if admin_del_res.status_code not in (200, 204):
            raise HTTPException(
                status_code=admin_del_res.status_code,
                detail={"error": "Failed to delete user from Supabase Auth.", "code": "AUTH_DELETE_FAILED"},
            )

    if authorization and authorization.startswith("Bearer "):
        invalidate_cached_token(authorization.split("Bearer ", 1)[1].strip())

    return {
        "message": "Account and all associated files and data permanently deleted.",
        "code": "ACCOUNT_DELETED",
    }


# Expose every API route under both root (/) and /api so Vercel single-project routing & local uvicorn both work
app.include_router(api_router)
app.include_router(api_router, prefix="/api")


handler = Mangum(app, lifespan="off")

if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="0.0.0.0", port=8000)
