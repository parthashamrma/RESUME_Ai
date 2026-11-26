# AI Resume Analyzer & ATS Scorer — Architecture & Technical Notes

**Project Name:** AI Resume Analyzer & ATS Scorer  
**Version:** 3.0.1  
**Status:** Production-Hardened Full Stack

---

## 1. Executive Summary

The **AI Resume Analyzer & ATS Scorer** evaluates `PDF` and `DOCX` resumes against target job descriptions using asynchronous NVIDIA NIM / OpenAI-compatible models paired with deterministic structural checks, generating an actionable `0–100` ATS scorecard, bullet rewrites, tailored cover letters, interview prep questions, and A/B draft comparisons.

Signed-in users store up to 10 resumes privately with Supabase Auth, PostgreSQL Row-Level Security (RLS), private storage buckets, and one-click permanent account deletion.

---

## 2. Technical Architecture

### 2.1 Frontend (`frontend/`)
- **Core Stack:** React 19 + Vite 8 + React Router v7 + Tailwind CSS v4 + Framer Motion
- **Validation & Auth:** Zod v4 (`noValidate` forms, strength meter), `@supabase/supabase-js` v2 with provider pre-checks (`/auth/v1/settings`), protected routes, password recovery, and centralized Axios error normalization (`api.js`)
- **Visualization & Export:** Recharts v3 (`PieChart` scorecard gauge & dashboard score history `AreaChart`) and direct programmatic `jsPDF` A4 PDF report generation

### 2.2 Backend (`backend/`)
- **Server:** FastAPI + Uvicorn (`AsyncOpenAI` + `httpx.AsyncClient` with `max_retries=0`, `28s` timeout, fallback model rotation, and degraded-model deferral)
- **Parsers:** `PyPDF2` with BOM-safe `%PDF` header scanning & encrypted-PDF rejection; `zipfile` + `xml.etree.ElementTree` DOCX extractor supporting tables & headers/footers with ZIP-bomb guards; explicit rejection of legacy `.doc`
- **Deployment:** Unified single-project Vercel configuration (`vercel.json` + `api/index.py` + `frontend/dist` + `/api` Vite dev proxy)
- **Caching & Protection:**
  - `BoundedLRUCache` (max 500 entries, SHA-256 keyed, deep-copy isolation)
  - Hashed `token_cache` (max 1,000 entries) with explicit invalidation on `/api/account` deletion
  - `SlidingWindowRateLimiter` (`15/hr` guest IP, `60/hr` authenticated user ID, refunded automatically on upstream `5xx`)
  - Request body size limit middleware (`5MB`), `4MB` single/combined chunked upload cap (aligned with Vercel's `4.5MB` limit), and security response headers

### 2.3 Database & Storage (`supabase/migrations/20261030_init_auth_resumes.sql`)
- **`public.resumes`:** User-scoped RLS (`auth.uid() = user_id`) plus `enforce_resume_limit` trigger capping stored resumes at 10 per user
- **Private Bucket `resumes`:** `5MB` limit, PDF/DOCX MIME restrictions, `{user_id}/*` RLS object policies, signed URL downloads

---

## 3. Request Flow (`POST /api/analyze`)

1. Frontend validates file (`<= 4MB`, PDF/DOCX) and job description (`20–10,000` chars) with Zod v4 and attaches the Supabase Bearer token if signed in.
2. FastAPI validates request size (`<= 5MB`), reads upload chunks (`<= 4MB`), verifies binary signatures, extracts normalized text, and computes deterministic `ats_checks`.
3. Rate limit is checked; SHA-256 `analysis_cache` is consulted before invoking `_run_llm_completion` with primary/fallback models.
4. Cleaned JSON + `ats_checks` + `is_guest` metadata are returned; on any `5xx` error, the consumed rate-limit slot is refunded cleanly.
