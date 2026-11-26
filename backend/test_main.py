import io
import json
import os
import sys
import unittest
import zipfile
from unittest.mock import AsyncMock, patch

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

from fastapi.testclient import TestClient

import main


def _build_docx_bytes(document_xml: str, header_xml: str | None = None) -> bytes:
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w", compression=zipfile.ZIP_DEFLATED) as zf:
        zf.writestr("word/document.xml", document_xml.encode("utf-8"))
        if header_xml is not None:
            zf.writestr("word/header1.xml", header_xml.encode("utf-8"))
    return buf.getvalue()


SAMPLE_DOCX_XML = """<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:body>
    <w:p><w:r><w:t>PROFESSIONAL SUMMARY &amp; EXPERIENCE: Senior Backend Engineer (2020 - Present) with 5+ years building FastAPI microservices and PostgreSQL databases.</w:t></w:r></w:p>
    <w:p><w:r><w:t>TECHNICAL SKILLS &amp; EDUCATION: B.Tech Computer Science | Python, FastAPI, PostgreSQL, Docker, Kubernetes</w:t></w:r></w:p>
    <w:tbl>
      <w:tr>
        <w:tc><w:p><w:r><w:t>Python</w:t></w:r></w:p></w:tc>
        <w:tc><w:p><w:r><w:t>Docker &amp; Kubernetes</w:t></w:r></w:p></w:tc>
      </w:tr>
      <w:tr>
        <w:tc><w:p><w:r><w:t>Improved API latency by 45%</w:t></w:r></w:p></w:tc>
        <w:tc><w:p><w:r><w:t>Scaled throughput to 50k+ RPS</w:t></w:r></w:p></w:tc>
      </w:tr>
    </w:tbl>
  </w:body>
</w:document>"""

SAMPLE_HEADER_XML = """<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:hdr xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:p><w:r><w:t>Jane Doe | jane.doe@example.com | +1 555-234-5678 | https://github.com/janedoe</w:t></w:r></w:p>
</w:hdr>"""


class TestResumeAnalyzerBackend(unittest.TestCase):
    def setUp(self):
        self.client = TestClient(main.app)
        main.rate_limiter.requests.clear()

    def test_health_endpoint(self):
        res = self.client.get("/health")
        self.assertEqual(res.status_code, 200)
        body = res.json()
        self.assertEqual(body["status"], "ok")
        self.assertIn("cacheEntries", body)

    def test_bounded_lru_cache_evicts_oldest(self):
        cache = main.BoundedLRUCache(max_size=2)
        cache.set("a", {"v": 1})
        cache.set("b", {"v": 2})
        self.assertEqual(cache.get("a"), {"v": 1})  # Moves 'a' to most-recent
        cache.set("c", {"v": 3})  # Should evict 'b'
        self.assertIsNone(cache.get("b"))
        self.assertEqual(cache.get("a"), {"v": 1})
        self.assertEqual(cache.get("c"), {"v": 3})

        # Ensure deep copy isolation
        mutated = cache.get("a")
        mutated["v"] = 999
        self.assertEqual(cache.get("a"), {"v": 1})

    def test_docx_extracts_headers_and_tables(self):
        docx_bytes = _build_docx_bytes(SAMPLE_DOCX_XML, SAMPLE_HEADER_XML)
        text, mime = main.validate_and_extract_text(docx_bytes, "resume.docx")
        self.assertEqual(
            mime,
            "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        )
        self.assertIn("jane.doe@example.com", text)
        self.assertIn("Python | Docker & Kubernetes", text)
        self.assertIn("Improved API latency by 45%", text)

        checks = main.compute_ats_checks(text, "resume.docx", mime)
        self.assertTrue(checks["has_email"])
        self.assertTrue(checks["has_phone"])
        self.assertTrue(checks["has_links"])
        self.assertGreaterEqual(checks["quantified_metrics_count"], 2)
        self.assertEqual(checks["file_format"], "DOCX")

    def test_rejects_legacy_doc_and_invalid_signatures(self):
        legacy_doc = b"\xd0\xcf\x11\xe0\xa1\xb1\x1a\xe1" + b"\x00" * 100
        res = self.client.post(
            "/analyze",
            files={"file": ("old.doc", legacy_doc, "application/msword")},
            data={"job_description": "Seeking an experienced Python engineer for backend APIs."},
        )
        self.assertEqual(res.status_code, 415)
        self.assertEqual(res.json()["code"], "LEGACY_DOC_UNSUPPORTED")

        fake_pdf = b"NOT_A_PDF" * 20
        res2 = self.client.post(
            "/analyze",
            files={"file": ("fake.pdf", fake_pdf, "application/pdf")},
            data={"job_description": "Seeking an experienced Python engineer for backend APIs."},
        )
        self.assertEqual(res2.status_code, 415)
        self.assertEqual(res2.json()["code"], "INVALID_FILE_SIGNATURE")

    def test_clean_model_json_handles_braces_in_strings_and_clamping(self):
        raw = json.dumps({
            "ats_score": 145,
            "job_title_detected": "Backend Engineer",
            "summary": "Matches Python {FastAPI} requirements well.",
            "score_breakdown": {"keyword_match": 88, "experience_relevance": -5},
            "matched_keywords": ["Python", "python", "FastAPI"],
            "missing_keywords": ["Kubernetes", "Redis"],
            "strengths": ["Built FastAPI APIs", "Reduced latency by 45%"],
            "improvement_tips": ["Metrics: Highlight {cloud} scale metrics"],
            "rewrite_suggestions": [
                {
                    "section": "Experience",
                    "before": "Worked on APIs",
                    "after": "Architected FastAPI services reducing p95 latency by 45%",
                    "reason": "Adds action verb and metric",
                }
            ],
            "interview_questions": [
                {
                    "question": "How do you prevent event-loop blocking in FastAPI?",
                    "focus": "Async Python",
                    "tip": "Discuss AsyncOpenAI and non-blocking I/O.",
                }
            ],
        })
        cleaned = main.clean_model_json(f"```json\n{raw}\n```")
        self.assertEqual(cleaned["ats_score"], 100)
        self.assertEqual(cleaned["score_breakdown"]["keyword_match"], 88)
        self.assertEqual(cleaned["score_breakdown"]["experience_relevance"], 0)
        self.assertEqual(cleaned["matched_keywords"], ["Python", "FastAPI"])
        self.assertEqual(len(cleaned["rewrite_suggestions"]), 1)
        self.assertEqual(len(cleaned["interview_questions"]), 1)

    def test_analyze_cover_letter_and_compare_endpoints(self):
        docx_bytes = _build_docx_bytes(SAMPLE_DOCX_XML, SAMPLE_HEADER_XML)
        mock_ai_json = json.dumps({
            "ats_score": 84,
            "job_title_detected": "Senior Backend Engineer",
            "summary": "Strong backend alignment with quantified latency gains.",
            "score_breakdown": {
                "keyword_match": 82,
                "experience_relevance": 88,
                "skills_alignment": 85,
                "formatting_impact": 80,
            },
            "matched_keywords": ["Python", "FastAPI", "PostgreSQL"],
            "missing_keywords": ["GraphQL", "Terraform"],
            "strengths": ["45% latency optimization", "Production FastAPI & Kubernetes"],
            "improvement_tips": ["Cloud: Mention Terraform or IaC if used."],
            "rewrite_suggestions": [],
            "interview_questions": [],
        })
        mock_cl_json = json.dumps({
            "subject_line": "Application for Senior Backend Engineer",
            "cover_letter": "Dear Hiring Manager,\n\nI am excited to apply...",
        })

        with patch.object(main, "_run_llm_completion", new_callable=AsyncMock) as mock_llm:
            mock_llm.return_value = mock_ai_json
            res = self.client.post(
                "/analyze",
                files={
                    "file": (
                        "resume.docx",
                        docx_bytes,
                        "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
                    )
                },
                data={"job_description": "We need a Senior Backend Engineer skilled in Python, FastAPI, PostgreSQL, and Terraform."},
            )
            self.assertEqual(res.status_code, 200)
            data = res.json()
            self.assertEqual(data["ats_score"], 84)
            self.assertTrue(data["is_guest"])
            self.assertTrue(data["ats_checks"]["has_email"])
            self.assertEqual(data["matched_keywords"], ["Python", "FastAPI", "PostgreSQL"])

            mock_llm.return_value = mock_cl_json
            cl_res = self.client.post(
                "/generate-cover-letter",
                files={
                    "file": (
                        "resume.docx",
                        docx_bytes,
                        "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
                    )
                },
                data={
                    "job_description": "We need a Senior Backend Engineer skilled in Python, FastAPI, PostgreSQL, and Terraform.",
                    "tone": "concise",
                },
            )
            self.assertEqual(cl_res.status_code, 200)
            self.assertEqual(cl_res.json()["tone"], "concise")
            self.assertIn("Dear Hiring Manager", cl_res.json()["cover_letter"])

            mock_llm.return_value = mock_ai_json
            cmp_res = self.client.post(
                "/compare",
                files=[
                    ("file_a", ("a.docx", docx_bytes, "application/vnd.openxmlformats-officedocument.wordprocessingml.document")),
                    ("file_b", ("b.docx", docx_bytes, "application/vnd.openxmlformats-officedocument.wordprocessingml.document")),
                ],
                data={"job_description": "We need a Senior Backend Engineer skilled in Python, FastAPI, PostgreSQL, and Terraform."},
            )
            self.assertEqual(cmp_res.status_code, 200)
            self.assertEqual(cmp_res.json()["winner"], "tie")
            self.assertEqual(cmp_res.json()["score_delta"], 0)

    def test_delete_account_requires_auth(self):
        res = self.client.delete("/api/account")
        self.assertEqual(res.status_code, 401)
        self.assertEqual(res.json()["code"], "UNAUTHORIZED")

    def test_rate_limiter_not_charged_on_validation_or_upstream_failure(self):
        # 1. Bad signature must not consume quota
        for _ in range(20):
            r = self.client.post(
                "/analyze",
                files={"file": ("bad.pdf", b"INVALID", "application/pdf")},
                data={"job_description": "Seeking senior software engineer with Python experience."},
            )
            self.assertEqual(r.status_code, 415)
        self.assertEqual(len(main.rate_limiter.requests), 0)

        # 2. Upstream 502 must refund the slot
        docx_bytes = _build_docx_bytes(SAMPLE_DOCX_XML, SAMPLE_HEADER_XML)
        with patch.object(main, "_run_llm_completion", new_callable=AsyncMock) as mock_llm:
            mock_llm.side_effect = main.HTTPException(status_code=502, detail="Provider down")
            r2 = self.client.post(
                "/analyze",
                files={
                    "file": (
                        "resume.docx",
                        docx_bytes,
                        "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
                    )
                },
                data={"job_description": "Seeking senior software engineer with Python FastAPI experience."},
            )
            self.assertEqual(r2.status_code, 502)
        guest_hits = sum(len(v) for v in main.rate_limiter.requests.values())
        self.assertEqual(guest_hits, 0)

    def test_pdf_with_leading_bom_and_mocked_reader(self):
        # Ensure %PDF within first 1024 bytes is accepted even with UTF-8 BOM prefix
        bom_pdf = b"\xef\xbb\xbf%PDF-1.4\n1 0 obj\n<<>>\nendobj\ntrailer\n<<>>\n%%EOF"
        with patch.object(main.PyPDF2, "PdfReader") as mock_reader_cls:
            mock_page = unittest.mock.MagicMock()
            mock_page.extract_text.return_value = (
                "Senior Backend Developer Python FastAPI PostgreSQL AWS Docker 6 years experience."
            )
            mock_reader = unittest.mock.MagicMock()
            mock_reader.is_encrypted = False
            mock_reader.pages = [mock_page]
            mock_reader_cls.return_value = mock_reader

            text, mime = main.validate_and_extract_text(bom_pdf, "bom_resume.pdf")
            self.assertEqual(mime, "application/pdf")
            self.assertIn("FastAPI", text)

    def test_verify_supabase_token_retries_and_invalidates_cache(self):
        import asyncio
        import httpx

        main.token_cache.clear()
        token = "unit-test-jwt-token"
        mock_user = {"id": "user-123", "email": "test@example.com"}

        resp_200 = unittest.mock.MagicMock()
        resp_200.status_code = 200
        resp_200.json.return_value = mock_user

        mock_http = AsyncMock()
        mock_http.get = AsyncMock(
            side_effect=[httpx.ConnectTimeout("transient tls timeout"), resp_200]
        )
        mock_client_cm = unittest.mock.MagicMock()
        mock_client_cm.__aenter__ = AsyncMock(return_value=mock_http)
        mock_client_cm.__aexit__ = AsyncMock(return_value=False)

        with patch.object(main, "SUPABASE_URL", "https://example.supabase.co"), patch.object(
            main, "SUPABASE_ANON_KEY", "anon-key"
        ), patch.object(main.httpx, "AsyncClient", return_value=mock_client_cm):
            user = asyncio.run(main.verify_supabase_token(token))
            self.assertEqual(user, mock_user)
            self.assertEqual(mock_http.get.await_count, 2)

            # Cached hit should avoid upstream HTTP request
            cached_user = asyncio.run(main.verify_supabase_token(token))
            self.assertEqual(cached_user, mock_user)
            self.assertEqual(mock_http.get.await_count, 2)

            # Invalidating cache removes entry cleanly
            main.invalidate_cached_token(token)
            self.assertNotIn(main._hash_token(token), main.token_cache)

            # 401 should stop immediately without retry
            resp_401 = unittest.mock.MagicMock()
            resp_401.status_code = 401
            mock_http.get = AsyncMock(return_value=resp_401)
            rejected = asyncio.run(main.verify_supabase_token("bad-token"))
            self.assertIsNone(rejected)
            self.assertEqual(mock_http.get.await_count, 1)

    def test_vercel_api_entrypoint_and_dual_routes(self):
        repo_root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
        if repo_root not in sys.path:
            sys.path.insert(0, repo_root)
        from api.index import app as vercel_app

        vercel_client = TestClient(vercel_app)
        self.assertEqual(vercel_client.get("/api/health").status_code, 200)
        self.assertEqual(vercel_client.delete("/api/account").status_code, 401)
        self.assertEqual(vercel_client.delete("/account").status_code, 401)

    def test_compare_combined_upload_limit_enforced(self):
        oversize = b"%PDF-1.4\n" + b"A" * (2 * 1024 * 1024 + 512 * 1024)
        res = self.client.post(
            "/api/compare",
            files=[
                ("file_a", ("a.pdf", oversize, "application/pdf")),
                ("file_b", ("b.pdf", oversize, "application/pdf")),
            ],
            data={"job_description": "Seeking senior backend engineer with Python FastAPI experience."},
        )
        self.assertEqual(res.status_code, 413)
        self.assertEqual(res.json()["code"], "FILE_TOO_LARGE")

    def test_rejects_non_resume_documents_without_charging_quota(self):
        # 1. Invoice DOCX should fail with 422 NOT_A_RESUME and consume zero rate-limit quota
        invoice_xml = """<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:body>
    <w:p><w:r><w:t>TAX INVOICE #INV-2026-8841 | Bill To: Acme Corp | Ship To: Warehouse 4</w:t></w:r></w:p>
    <w:p><w:r><w:t>Subtotal: $1,200.00 | GSTIN: 27ABCDE1234F1Z5 | Grand Total: $1,416.00 | Payment Due: Dec 15, 2026</w:t></w:r></w:p>
  </w:body>
</w:document>"""
        invoice_bytes = _build_docx_bytes(invoice_xml)
        r_inv = self.client.post(
            "/api/analyze",
            files={"file": ("invoice.docx", invoice_bytes, "application/vnd.openxmlformats-officedocument.wordprocessingml.document")},
            data={"job_description": "Seeking senior backend engineer with Python and FastAPI experience."},
        )
        self.assertEqual(r_inv.status_code, 422)
        self.assertEqual(r_inv.json()["code"], "NOT_A_RESUME")
        self.assertIn("invoice", r_inv.json()["error"].lower())
        self.assertEqual(len(main.rate_limiter.requests), 0)

        # 2. Random non-career article PDF should fail cleanly with 422 NOT_A_RESUME
        essay_pdf = b"%PDF-1.4\n1 0 obj\n<<>>\nendobj\n%%EOF"
        with patch.object(main.PyPDF2, "PdfReader") as mock_reader_cls:
            mock_page = unittest.mock.MagicMock()
            mock_page.extract_text.return_value = (
                "Photosynthesis is the biochemical process by which plants convert sunlight, "
                "water, and carbon dioxide into glucose and oxygen inside chloroplasts."
            )
            mock_reader = unittest.mock.MagicMock()
            mock_reader.is_encrypted = False
            mock_reader.pages = [mock_page]
            mock_reader_cls.return_value = mock_reader

            r_essay = self.client.post(
                "/api/analyze",
                files={"file": ("biology_notes.pdf", essay_pdf, "application/pdf")},
                data={"job_description": "Seeking senior backend engineer with Python and FastAPI experience."},
            )
            self.assertEqual(r_essay.status_code, 422)
            self.assertEqual(r_essay.json()["code"], "NOT_A_RESUME")

        # 3. Cover letter uploaded instead of resume should be rejected cleanly on /generate-cover-letter & /compare too
        cover_xml = """<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:body>
    <w:p><w:r><w:t>Dear Hiring Manager, I am excited to express my strong interest in your engineering opening at Acme.</w:t></w:r></w:p>
    <w:p><w:r><w:t>Thank you for your time and consideration regarding this opportunity. Sincerely, Alex Rivera.</w:t></w:r></w:p>
  </w:body>
</w:document>"""
        cover_bytes = _build_docx_bytes(cover_xml)
        r_cover = self.client.post(
            "/api/generate-cover-letter",
            files={"file": ("my_letter.docx", cover_bytes, "application/vnd.openxmlformats-officedocument.wordprocessingml.document")},
            data={"job_description": "Seeking senior backend engineer with Python and FastAPI experience."},
        )
        self.assertEqual(r_cover.status_code, 422)
        self.assertEqual(r_cover.json()["code"], "NOT_A_RESUME")

        # 4. Borderline ambiguous document (1 section + >=25 words -> enters AI verifier)
        main.resume_check_cache._store.clear()
        with patch.object(main.PyPDF2, "PdfReader") as mock_reader_cls, patch.object(
            main, "NVIDIA_API_KEY", "test-api-key-mock"
        ), patch.object(main, "_run_llm_completion", new_callable=AsyncMock) as mock_llm:
            mock_page = unittest.mock.MagicMock()
            mock_page.extract_text.return_value = (
                "SUMMARY: Internal product roadmap planning notes and quarterly cloud architecture meeting agenda "
                "prepared with contact jane@example.com covering team vendor milestones and sprint timelines."
            )
            mock_reader = unittest.mock.MagicMock()
            mock_reader.is_encrypted = False
            mock_reader.pages = [mock_page]
            mock_reader_cls.return_value = mock_reader
            mock_llm.return_value = json.dumps({"is_resume": False, "document_type": "meeting agenda"})

            r_border = self.client.post(
                "/api/analyze",
                files={"file": ("agenda.pdf", essay_pdf, "application/pdf")},
                data={"job_description": "Seeking senior backend engineer with Python and FastAPI experience."},
            )
            self.assertEqual(r_border.status_code, 422)
            self.assertEqual(r_border.json()["code"], "NOT_A_RESUME")
            mock_llm.assert_awaited_once()

        # 5. College minor project report (even with email+phone+college) must be rejected cleanly
        report_xml = """<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:body>
    <w:p><w:r><w:t>MINOR PROJECT REPORT: SMART TRAFFIC MANAGEMENT SYSTEM. Submitted by: Rahul Kumar (Enrollment No: 0123CS221045), Department of Computer Science.</w:t></w:r></w:p>
    <w:p><w:r><w:t>ABSTRACT: Chapter 1 Introduction. Acknowledgement and Literature Review. Contact: rahul@college.edu, +91 9876543210.</w:t></w:r></w:p>
  </w:body>
</w:document>"""
        report_bytes = _build_docx_bytes(report_xml)
        r_rep = self.client.post(
            "/api/analyze",
            files={"file": ("project_report.docx", report_bytes, "application/vnd.openxmlformats-officedocument.wordprocessingml.document")},
            data={"job_description": "Seeking senior backend engineer with Python and FastAPI experience."},
        )
        self.assertEqual(r_rep.status_code, 422)
        self.assertEqual(r_rep.json()["code"], "NOT_A_RESUME")

    def test_keyword_grounding_and_score_calibration(self):
        # String percentages/ratios must parse without falling back to 65
        self.assertEqual(main._clamp_score("78%", 65), 78)
        self.assertEqual(main._clamp_score("84/100", 65), 84)

        # Hallucinated matched keywords & false missing keywords must be stripped/reconciled
        raw_res = {
            "ats_score": 45,
            "score_breakdown": {
                "keyword_match": 10,
                "experience_relevance": 15,
                "skills_alignment": 10,
                "formatting_impact": 60,
            },
            "matched_keywords": ["Pharmacology", "Drug Dispensing"],
            "missing_keywords": ["Python", "FastAPI", "Clinical Audits"],
        }
        wrong_resume = "EXPERIENCE: Pharmacist at Apollo. Managed Drug Dispensing, Pharmacology, and Clinical Audits."
        jd = "Hiring Backend Engineer skilled in Python, FastAPI, PostgreSQL, and Docker."
        calibrated = main.ground_and_calibrate_analysis(raw_res, wrong_resume, jd)
        self.assertEqual(calibrated["matched_keywords"], [])
        self.assertNotIn("Clinical Audits", calibrated["missing_keywords"])
        self.assertIn("Python", calibrated["missing_keywords"])
        self.assertLessEqual(calibrated["ats_score"], 25)

        # Prompt-level is_valid_resume=false check raises 422 and refunds quota
        main.analysis_cache._store.clear()
        docx_bytes = _build_docx_bytes(SAMPLE_DOCX_XML, SAMPLE_HEADER_XML)
        with patch.object(main, "_run_llm_completion", new_callable=AsyncMock) as mock_llm:
            mock_llm.return_value = json.dumps({"is_valid_resume": False, "non_resume_reason": "technical whitepaper"})
            res = self.client.post(
                "/api/analyze",
                files={"file": ("whitepaper.docx", docx_bytes, "application/vnd.openxmlformats-officedocument.wordprocessingml.document")},
                data={"job_description": "Seeking senior backend engineer with Python and FastAPI experience."},
            )
            self.assertEqual(res.status_code, 422)
            self.assertEqual(res.json()["code"], "NOT_A_RESUME")
        self.assertEqual(sum(len(v) for v in main.rate_limiter.requests.values()), 0)


if __name__ == "__main__":
    unittest.main()
