# VitalPulse AI — Health & Fitness Planner

A production-minded, AI-powered general wellness, nutrition, and workout planning platform built with **Next.js (TypeScript)**, **FastAPI**, **Neon PostgreSQL**, and **Groq**.

> **Health & Wellness Disclaimer:** VitalPulse AI is a general wellness and fitness planning application, not a medical device. It does not diagnose medical conditions, prescribe medications or treatments, or provide clinically verified nutritional data. Always consult a qualified physician, registered dietitian, or physiotherapist before starting a new diet or exercise regimen—especially if you have pre-existing conditions, allergies, or injuries.

---

## Architecture

```text
[ Browser (Next.js App Router) ]
        │  REST JSON + Bearer JWT (NEXT_PUBLIC_API_URL)
        ▼
[ FastAPI Backend (Python) ]
   ├── Argon2id Password Hashing & JWT Verification
   ├── SlowAPI Rate Limiting (Auth + AI endpoints)
   ├── Strict CORS Allowlist (FRONTEND_URL)
   ├── Health & Safety Screening (calorie floors, allergies, injuries)
   ├── Groq Python SDK (GROQ_API_KEY + GROQ_MODEL, server-side only)
   └── SQLAlchemy ORM + Alembic Migrations
        │  TLS/SSL (DATABASE_URL, server-side only)
        ▼
[ Neon PostgreSQL ]
```

### Project Structure

```text
ai-health-fitness-planner/
├── .gitignore
├── README.md
├── frontend/
│   ├── .env.example
│   ├── package.json
│   ├── public/
│   └── src/
│       ├── app/            # /, /login, /register, /forgot-password, /dashboard, /diet, /workout, /tracker, /habits, /assistant, /profile
│       ├── components/     # shadcn/ui primitives, AppShell, Recharts, state views
│       ├── lib/            # Typed API client & AuthContext
│       └── types/          # Shared TypeScript interfaces
└── backend/
    ├── .env.example
    ├── alembic.ini
    ├── requirements.txt
    ├── main.py             # FastAPI entrypoint
    ├── tests/              # Pytest API & security suite
    └── app/
        ├── api/            # auth, profile, tracker, dashboard, diet, workout, assistant, habits, reports, account
        ├── core/           # Pydantic Settings config, Argon2/JWT security, rate limiter, safety rules
        ├── database/       # Neon SQLAlchemy engine/session & Alembic migrations
        ├── models/         # ORM entities scoped by user_id
        ├── schemas/        # Pydantic v2 validation & AI structured output schemas
        ├── services/       # Groq service integration
        └── utils/          # Input sanitization helpers
```

---

## Security Controls

- **Zero Secrets in Frontend:** `GROQ_API_KEY` and `DATABASE_URL` exist strictly in backend environment variables via Pydantic Settings.
- **Password & Token Security:** Argon2id hashing (`argon2-cffi`), short-lived access JWTs, and rotating SHA-256-hashed refresh tokens with revocation.
- **Per-User Data Isolation:** Every database query, export, and delete action filters strictly by `current_user.id`.
- **Rate Limiting & CORS:** SlowAPI rate limits on `/api/auth/*` and AI endpoints (`/diet/generate`, `/diet/plans/*/regenerate-meal`, `/workout/generate`, `/assistant/chat`), plus CORS restricted to `FRONTEND_URL`.
- **Safe Error Handling:** Global exception handler hides stack traces and internal configuration details from clients.

---

## Local Development Setup

### 1. Backend (FastAPI + Neon PostgreSQL)

1. Create a free PostgreSQL database on [Neon](https://neon.tech) and copy its SSL connection string.
2. Create a free API key on [Groq Console](https://console.groq.com).
3. Copy `backend/.env.example` to `backend/.env` and fill in your values (never commit `.env`):

```powershell
cd backend
copy .env.example .env
```

4. Activate the virtual environment, run Alembic migrations, and start the API:

```powershell
.\.venv\Scripts\python.exe -m alembic upgrade head
.\.venv\Scripts\python.exe -m uvicorn main:app --reload --port 8000
```

5. Run the backend test suite (uses an isolated temporary SQLite database):

```powershell
.\.venv\Scripts\python.exe -m pytest -v
```

### 2. Frontend (Next.js)

1. Copy `frontend/.env.example` to `frontend/.env.local`:

```powershell
cd frontend
copy .env.example .env.local
```

2. Install packages (if not already installed) and start the dev server:

```powershell
npm install
npm run dev
```

Open `http://localhost:3000`.

---

## Free-Tier Deployment Guide

### Database (Neon PostgreSQL — Free Tier)
1. Create a Neon project and database.
2. Copy the pooled or direct connection string with `?sslmode=require`.
3. Run `alembic upgrade head` locally (pointing `DATABASE_URL` to Neon) or as a pre-deploy command on your backend host.

### Backend (Render / Railway / Fly.io — Free Tier)
1. Deploy the `backend/` directory as a Python web service.
2. Build command: `pip install -r requirements.txt`
3. Start command: `alembic upgrade head && uvicorn main:app --host 0.0.0.0 --port $PORT`
4. Set environment variables in the host dashboard:
   - `ENVIRONMENT=production`
   - `FRONTEND_URL=https://your-frontend.vercel.app`
   - `DATABASE_URL=postgresql+psycopg://...` (your Neon URL with `?sslmode=require`)
   - `JWT_SECRET=<64-char random hex secret>`
   - `GROQ_API_KEY=<your-groq-key>`
   - `GROQ_MODEL=llama-3.3-70b-versatile`

### Frontend (Vercel — Free Tier)
1. Import the repository into Vercel and set the **Root Directory** to `frontend`.
2. Add environment variable:
   - `NEXT_PUBLIC_API_URL=https://your-backend-service.onrender.com`
3. Deploy. Vercel builds Next.js automatically and serves it over HTTPS.
