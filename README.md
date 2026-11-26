# AI Resume Analyzer & ATS Scorer (v3.0.1)

A full-stack AI-powered **Applicant Tracking System (ATS) resume analyzer, A/B comparison suite, cover letter generator, and private resume vault** built with React 19, FastAPI, Supabase Auth/Storage, and OpenAI-compatible NVIDIA NIM models — configured for **single-project deployment on Vercel** (frontend SPA + `/api/*` Python serverless backend on one domain).

---

## Key Features

### Resume Analysis & Optimization (`/analyzer`)
- **Single & A/B Comparison Modes:** Evaluate one resume (`PDF` or `DOCX`, up to `4MB`) against a job description, or compare **two resume drafts side-by-side** (`POST /api/compare`, combined `4MB` cap) to see the winner and `score_delta`.
- **ATS Scorecard & Breakdown:** Overall `0–100` match score with dynamic color themes, category scores (**Keyword Match**, **Experience Relevance**, **Skills Alignment**, **Formatting & Impact**), matched vs. missing clickable-to-copy keywords, strengths, and actionable recommendations.
- **Deterministic Formatting & Contact Audit (`ats_checks`):** Server-side verification of email, phone, portfolio/GitHub/LinkedIn links, word count, estimated page count, quantified metric count, and core resume sections without relying solely on LLM guesses.
- **Bullet Rewrites & Interview Prep Tabs:** Role-specific before/after bullet rewrite suggestions and tailored technical/behavioral interview questions derived from resume gaps.
- **Cover Letter AI (`POST /api/generate-cover-letter`):** Generates ready-to-send tailored cover letters with subject lines in `professional`, `enthusiastic`, or `concise` tones.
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
- **Strict File & Resume Verification:**
  - `5MB` request body limit middleware and `4MB` chunked upload reader (`4MB` combined cap on `/compare`) aligned safely inside Vercel's `4.5MB` serverless payload limit.
  - PDF magic-byte validation (`%PDF` within first 1024 bytes for UTF-8 BOM safety), encrypted PDF rejection, legacy `.doc` rejection (`415 LEGACY_DOC_UNSUPPORTED`), and DOCX ZIP-bomb / XML size guards with full table & header/footer extraction.
  - **Resume vs. Non-Resume Validation (`422 NOT_A_RESUME`):** Screens uploaded PDF/DOCX documents using structural resume signals + non-resume patterns (invoices, bank statements, tickets, exams/papers, legal contracts, medical records, cover letters) with an AI fallback check for borderline documents — rejecting non-resumes before charging quota or running scoring.
- **Non-Blocking Async AI Pipeline with Fallback:** `AsyncOpenAI` + `httpx.AsyncClient` with `max_retries=0`, 28s per-model timeout, automatic fallback model rotation (`FALLBACK_MODELS`), degraded-model deferral (`DEGRADED_NIM_MODELS`), bounded SHA-256 `BoundedLRUCache` (500 entries, deep-copy isolation), and quota refund on upstream `5xx` errors.
- **Auth & Row-Level Security:** Short-lived hashed `token_cache` (SHA-256 keys, bounded to 1,000 entries), HTTP security headers (`X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy`), and PostgreSQL/Storage RLS policies scoping every record and file to `auth.uid() = user_id`.

---

## Tech Stack

| Layer | Technologies |
| --- | --- |
| **Frontend** | React 19, Vite 8, React Router v7, Tailwind CSS v4, Framer Motion, Recharts v3, Zod v4, Axios, jsPDF, Lucide React |
| **Backend** | Python 3.10+, FastAPI, Uvicorn, OpenAI Async SDK, `httpx`, `PyPDF2`, `python-dotenv`, `Mangum` |
| **Hosting** | Single-project **Vercel** (`frontend/dist` static SPA + `api/index.py` Python ASGI function) |
| **Auth & Storage** | Supabase Auth, PostgreSQL (RLS + 10-resume quota trigger), Supabase Private Storage (`resumes` bucket) |
| **AI Provider** | NVIDIA NIM (`poolside/laguna-xs-2.1`, `nvidia/nemotron-3-nano-omni-30b-a3b-reasoning`, or any OpenAI-compatible API) |

---

## Project Structure

```text
Ai resume analyzer/
├── api/
│   └── index.py                 # Vercel Python entrypoint exporting FastAPI `app`
├── backend/
│   ├── main.py                  # FastAPI server, parsers, rate limiter, AI pipeline, dual routes (/ & /api)
│   ├── test_main.py             # Unit tests (unittest + mocked LLM/auth/PDF checks)
│   ├── requirements.txt
│   └── .env.example             # Backend environment template (no real keys)
├── frontend/
│   ├── src/
│   │   ├── components/          # Header, LandingPage, AnalyzerSection, ResultsDashboard, ProtectedRoute, ErrorBoundary, InfoModal
│   │   ├── context/             # AuthContext, useAuth, ToastContext, useToast
│   │   ├── lib/                 # Supabase client setup
│   │   ├── pages/               # Login, Signup, ForgotPassword, ResetPassword, Dashboard, MyResumes
│   │   ├── services/            # Axios client (defaults to /api) + Supabase storage helpers
│   │   └── utils/               # Zod v4 schemas & helpers
│   ├── eslint.config.js
│   ├── vite.config.js           # Proxies /api -> http://127.0.0.1:8000 during local dev
│   ├── package.json
│   └── .env.example             # Frontend environment template (no real keys)
├── supabase/
│   └── migrations/
│       └── 20261030_init_auth_resumes.sql   # DB table, RLS policies, 10-resume limit trigger, storage bucket policies
├── .gitignore
├── package.json                 # Root concurrently scripts (dev, start, install:all)
├── requirements.txt             # Root Python requirements for Vercel Python builder
├── run_app.bat                  # Windows two-terminal launcher
└── vercel.json                  # Single-project Vercel build (frontend/dist), Python function (api/index.py) & SPA/API rewrites
```

---

## Single-Project Deployment on Vercel (Recommended)

This repository is pre-configured via [`vercel.json`](vercel.json) and [`api/index.py`](api/index.py) so you only need **one Vercel project** on a single domain (no separate backend host or cross-origin CORS setup required):

1. Import your GitHub repo (`main` branch) into **Vercel** with the **Root Directory** left as `.` (repository root). Note: `vercel.json` sets `"framework": null` (`Other`) so Vercel serves `frontend/dist` from CDN alongside `/api/index.py` (do not set Framework Preset to `FastAPI` in Vercel Dashboard).
2. Add these **Environment Variables** in Vercel Project Settings:
   - `NVIDIA_BASE_URL` = `https://integrate.api.nvidia.com/v1`
   - `NVIDIA_API_KEY` = *(your NVIDIA API key)*
   - `NVIDIA_MODEL` = `poolside/laguna-xs-2.1`
   - `FAST_MODEL` = `nvidia/nemotron-3-nano-omni-30b-a3b-reasoning`
   - `SUPABASE_URL` = *(your Supabase Project URL)*
   - `SUPABASE_ANON_KEY` = *(your Supabase anon key)*
   - `SUPABASE_SERVICE_ROLE_KEY` = *(your Supabase service role key)*
   - `VITE_API_BASE_URL` = `/api` *(optional — defaults to `/api` automatically)*
   - `VITE_SUPABASE_URL` = *(same Supabase Project URL)*
   - `VITE_SUPABASE_ANON_KEY` = *(same Supabase anon key)*
   - `ALLOWED_ORIGINS` = `https://<your-app>.vercel.app`
3. Deploy! Vercel builds `frontend/dist`, deploys `api/index.py` with `maxDuration: 60`, routes `/api/*` to FastAPI, and serves the React SPA for all other routes.
4. Update **Supabase Dashboard -> Authentication -> URL Configuration**:
   - **Site URL:** `https://<your-app>.vercel.app`
   - **Redirect URLs:** `https://<your-app>.vercel.app/**`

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
Fill in `NVIDIA_API_KEY`, `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, and `ALLOWED_ORIGINS`.

**Frontend (`frontend/.env`):**
```bash
cp frontend/.env.example frontend/.env
```
Fill in `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, and keep `VITE_API_BASE_URL=/api` (Vite's dev server automatically proxies `/api` to `http://127.0.0.1:8000`).

### 4. Configure Supabase Database, Storage & Auth
1. Run [`supabase/migrations/20261030_init_auth_resumes.sql`](supabase/migrations/20261030_init_auth_resumes.sql) in the **Supabase SQL Editor** to create `public.resumes`, the `10`-resume limit trigger, the private `resumes` bucket, and user-scoped RLS policies.
2. Add `http://localhost:5173/dashboard` and `http://localhost:5173/reset-password` under **Authentication -> URL Configuration**.
3. *(Optional)* To enable **Continue with Google**, enable **Authentication -> Providers -> Google** in Supabase with your Google OAuth Client ID and Client Secret.

### 5. Run Locally
```bash
npm run dev
```
*(Or on Windows, double-click `run_app.bat`.)*
- App URL: `http://localhost:5173`
- Backend Swagger UI: `http://localhost:8000/docs`

---

## API Reference

All backend routes are mounted at both `/<route>` and `/api/<route>`:

| Method & Path | Auth | Purpose |
| --- | --- | --- |
| `GET /` & `GET /api` | Public | Basic API status banner |
| `GET /api/health` | Public | Configured models, provider/Supabase status, and cache count |
| `POST /api/analyze` | Optional Bearer JWT | Analyze single `PDF`/`DOCX` resume (`<= 4MB`) vs. `job_description` |
| `POST /api/generate-cover-letter` | Optional Bearer JWT | Generate cover letter (`professional`, `enthusiastic`, or `concise`) |
| `POST /api/compare` | Optional Bearer JWT | Side-by-side comparison of `file_a` and `file_b` (`<= 4MB` combined) |
| `DELETE /api/account` | Required Bearer JWT | Permanently purge storage files, DB records, and Auth account |

---

## Verification & Tests

```bash
npm --prefix frontend run lint
npm --prefix frontend run build
python -m unittest backend/test_main.py -v
```
