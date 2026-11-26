# AI Resume Analyzer & ATS Scorer (v3.0.1)

A full-stack AI-powered **Applicant Tracking System (ATS) resume analyzer, A/B comparison suite, cover letter generator, and private resume vault** built with React 19, FastAPI, Supabase Auth/Storage, and OpenAI-compatible NVIDIA NIM models.

---

## Key Features

### Resume Analysis & Optimization (`/analyzer`)
- **Single & A/B Comparison Modes:** Evaluate one resume (`PDF` or `DOCX`) against a job description, or compare **two resume drafts side-by-side** (`POST /compare`) to see the winner and `score_delta`.
- **ATS Scorecard & Breakdown:** Overall `0–100` match score with dynamic color themes, category scores (**Keyword Match**, **Experience Relevance**, **Skills Alignment**, **Formatting & Impact**), matched vs. missing clickable-to-copy keywords, strengths, and actionable recommendations.
- **Deterministic Formatting & Contact Audit (`ats_checks`):** Server-side verification of email, phone, portfolio/GitHub/LinkedIn links, word count, estimated page count, quantified metric count, and core resume sections without relying solely on LLM guesses.
- **Bullet Rewrites & Interview Prep Tabs:** Role-specific before/after bullet rewrite suggestions and tailored technical/behavioral interview questions derived from resume gaps.
- **Cover Letter AI (`POST /generate-cover-letter`):** Generates ready-to-send tailored cover letters with subject lines in `professional`, `enthusiastic`, or `concise` tones.
- **PDF Scorecard Export:** Client-side color-coded A4 PDF scorecard export built with `jsPDF`.

### Authentication & Private Resume Vault (Supabase)
- **Guest Mode + Authenticated Cloud Storage:** Guests run scans purely in memory (`15 req/hr` per IP); logged-in users unlock `60 req/hr` and private cloud storage.
- **Full Auth Suite:** Email & Password Sign Up / Sign In (`/login`, `/signup`), email verification resend flow, Forgot/Reset Password recovery (`/forgot-password`, `/reset-password`), Google OAuth provider availability pre-check (`/auth/v1/settings`), Zod schema validation, and protected routes (`/dashboard`, `/my-resumes`).
- **Dashboard & Saved Resumes (`/dashboard`, `/my-resumes`):**
  - 4 summary stat cards (Saved Resumes `/10` quota, Average Score, Best Score, RLS Encryption status) plus Recharts ATS score progression `AreaChart`.
  - Search, sort (`newest`, highest/lowest score, alphabetical), inspect snapshots, copy missing keywords, rename records, download via 5-minute signed URLs, delete records cleanly (storage object first, then DB row), and compare two saved analyses side-by-side.
  - **Permanent Account Deletion (`DELETE /api/account`):** Authenticated server endpoint that deletes paginated objects from Supabase Storage (`resumes`), purges `public.resumes` rows, deletes the Supabase Auth user via Admin API, and invalidates cached JWTs.

---

## Security & Reliability Hardening

- **Secrets Isolation:** `.env` files (`.env`, `frontend/.env`, `backend/.env`, `.env.*`), keys/certificates (`*.pem`, `*.key`, etc.), dependencies (`node_modules/`), virtual environments, and build outputs are excluded by `.gitignore`. Only sanitized `.env.example` templates are committed.
- **Strict File & Payload Validation:**
  - `12MB` request body limit middleware (`413 FILE_TOO_LARGE`) and `5MB` chunked upload reader.
  - PDF magic-byte validation (`%PDF` within first 1024 bytes for UTF-8 BOM safety), encrypted PDF rejection, legacy `.doc` rejection (`415 LEGACY_DOC_UNSUPPORTED`), and DOCX ZIP-bomb / XML size guards with full table & header/footer extraction.
- **Non-Blocking Async AI Pipeline with Fallback:** `AsyncOpenAI` + `httpx.AsyncClient` with `max_retries=0`, 28s per-model timeout, automatic fallback model rotation (`FALLBACK_MODELS`), degraded-model deferral (`DEGRADED_NIM_MODELS`), bounded SHA-256 `BoundedLRUCache` (500 entries, deep-copy isolation), and quota refund on upstream `5xx` errors.
- **Auth & Row-Level Security:** Short-lived hashed `token_cache` (SHA-256 keys, bounded to 1,000 entries), HTTP security headers (`X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy`), and PostgreSQL/Storage RLS policies scoping every record and file to `auth.uid() = user_id`.

---

## Tech Stack

| Layer | Technologies |
| --- | --- |
| **Frontend** | React 19, Vite 8, React Router v7, Tailwind CSS v4, Framer Motion, Recharts v3, Zod v4, Axios, jsPDF, Lucide React |
| **Backend** | Python 3.10+, FastAPI, Uvicorn, OpenAI Async SDK, `httpx`, `PyPDF2`, `python-dotenv`, `Mangum` |
| **Auth & Storage** | Supabase Auth, PostgreSQL (RLS + 10-resume quota trigger), Supabase Private Storage (`resumes` bucket) |
| **AI Provider** | NVIDIA NIM (`poolside/laguna-xs-2.1`, `nvidia/nemotron-3-nano-omni-30b-a3b-reasoning`, or any OpenAI-compatible API) |

---

## Project Structure

```text
Ai resume analyzer/
├── backend/
│   ├── main.py                  # FastAPI server, parsers, rate limiter, AI pipeline, /api/account
│   ├── test_main.py             # Unit tests (unittest + mocked LLM/auth/PDF checks)
│   ├── requirements.txt
│   └── .env.example             # Backend environment template (no real keys)
├── frontend/
│   ├── src/
│   │   ├── components/          # Header, LandingPage, AnalyzerSection, ResultsDashboard, ProtectedRoute, ErrorBoundary, InfoModal
│   │   ├── context/             # AuthContext, useAuth, ToastContext, useToast
│   │   ├── lib/                 # Supabase client setup
│   │   ├── pages/               # Login, Signup, ForgotPassword, ResetPassword, Dashboard, MyResumes
│   │   ├── services/            # Axios client + normalized error handling + Supabase storage helpers
│   │   └── utils/               # Zod v4 schemas & helpers
│   ├── eslint.config.js
│   ├── package.json
│   └── .env.example             # Frontend environment template (no real keys)
├── supabase/
│   └── migrations/
│       └── 20261030_init_auth_resumes.sql   # DB table, RLS policies, 10-resume limit trigger, storage bucket policies
├── .gitignore
├── package.json                 # Root concurrently scripts (dev, start, install:all)
├── run_app.bat                  # Windows two-terminal launcher
└── vercel.json                  # Serverless FastAPI deployment config
```

---

## Local Setup Guide

### 1. Prerequisites
- **Node.js 18+** & `npm`
- **Python 3.10+** & `pip`
- An API key from [NVIDIA Build](https://build.nvidia.com) (or an OpenAI-compatible endpoint)
- A [Supabase](https://supabase.com) project (optional for guest-only scanning; required for login, saved resumes, and account deletion)

### 2. Install Dependencies
From the project root:
```bash
npm install
npm run install:all
```

### 3. Configure Environment Variables

Copy both templates to local `.env` files (never commit `.env` files):

**Backend (`backend/.env`):**
```bash
cp backend/.env.example backend/.env
```
Fill in:
- `NVIDIA_BASE_URL` (default: `https://integrate.api.nvidia.com/v1`)
- `NVIDIA_API_KEY`
- `NVIDIA_MODEL` (default: `poolside/laguna-xs-2.1`)
- `FAST_MODEL` (default: `nvidia/nemotron-3-nano-omni-30b-a3b-reasoning`)
- `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`
- `ALLOWED_ORIGINS` (comma-separated frontend URLs)

**Frontend (`frontend/.env`):**
```bash
cp frontend/.env.example frontend/.env
```
Fill in:
- `VITE_API_BASE_URL=http://localhost:8000`
- `VITE_SUPABASE_URL`
- `VITE_SUPABASE_ANON_KEY`

### 4. Configure Supabase Database, Storage & Auth
1. Run the SQL migration [`supabase/migrations/20261030_init_auth_resumes.sql`](supabase/migrations/20261030_init_auth_resumes.sql) in the **Supabase SQL Editor**. This creates `public.resumes`, the `10`-resume quota trigger, the private `resumes` storage bucket, and user-scoped RLS policies.
2. Under **Authentication -> URL Configuration**, add your local/production redirect URLs (for example `http://localhost:5173/dashboard` and `http://localhost:5173/reset-password`).
3. *(Optional)* To enable **Continue with Google**, turn on **Authentication -> Providers -> Google** in Supabase with your Google OAuth Client ID and Client Secret. When disabled, the UI displays a **Not Enabled** badge and keeps users safely on the sign-in form.

### 5. Run the App
Start both Vite frontend (`http://localhost:5173`) and FastAPI backend (`http://localhost:8000`) together:
```bash
npm run dev
```
*(Or on Windows, double-click `run_app.bat`.)*

FastAPI interactive docs are available at `http://localhost:8000/docs`.

---

## API Reference

| Method & Path | Auth | Purpose |
| --- | --- | --- |
| `GET /` | Public | Basic API health banner |
| `GET /health` | Public | Configured models, provider/Supabase status, and cache count |
| `POST /analyze` | Optional Bearer JWT | Analyze single `PDF`/`DOCX` resume vs. `job_description` |
| `POST /generate-cover-letter` | Optional Bearer JWT | Generate cover letter (`professional`, `enthusiastic`, or `concise`) |
| `POST /compare` | Optional Bearer JWT | Side-by-side comparison of `file_a` and `file_b` against one JD |
| `DELETE /api/account` | Required Bearer JWT | Permanently purge storage files, DB records, and Auth account |

---

## Verification & Tests

Run frontend linting, production build check, and backend unit tests:
```bash
npm --prefix frontend run lint
npm --prefix frontend run build
python -m unittest backend/test_main.py -v
```
