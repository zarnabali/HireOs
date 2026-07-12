# HireOS Render Deployment Guide

This project deploys as three services:

```text
frontend on Vercel
  -> backend on Render
  -> AI-Service on Render
  -> Supabase + OpenAI
```

For the current MVP, deploy Redis/Celery later. The active AI endpoints run through FastAPI request/response routes. Celery is only required for future queued/bulk jobs.

## Deploy Order

1. Supabase
2. AI-Service on Render
3. Backend on Render
4. Frontend on Vercel
5. Optional Redis + Celery worker

## 1. Supabase

Before Render deployment, confirm:

- Database migrations are applied.
- Storage bucket exists: `resumes`.
- You have these values:
  - `SUPABASE_URL`
  - `SUPABASE_ANON_KEY`
  - `SUPABASE_SERVICE_ROLE_KEY`

Do not put the service-role key in frontend env vars.

## 2. AI-Service on Render

Create a Render Web Service from the repo.

Recommended settings:

```text
Name: hireos-ai-service
Runtime: Docker
Dockerfile Path: ./AI-Service/Dockerfile
Docker Context: ./AI-Service
Health Check Path: /health
```

Environment variables:

```env
ENVIRONMENT=production
AI_SERVICE_API_KEY=<generate-a-long-random-secret>
BACKEND_INTERNAL_URL=https://your-backend.onrender.com/api/v1/internal/agent
AGENT_SERVICE_API_KEY=<same-value-as-backend-agent-service-key>
OPENAI_API_KEY=<your-openai-api-key>
OPENAI_MODEL=gpt-4o-mini
CORS_ORIGINS=https://your-vercel-app.vercel.app
DOCUMENT_EXTRACTOR_ROOT=Agentic-Document-Extraction-PDF
DOCUMENT_EXTRACTOR_ENABLED=true
DOCUMENT_EXTRACTOR_PROVIDER=openai
DOCUMENT_EXTRACTOR_DPI=200
DOCUMENT_EXTRACTOR_MAX_IMAGE_DIMENSION=2048
```

After deploy, verify:

```text
https://your-ai-service.onrender.com/health
```

Expected response contains:

```json
{ "status": "ok", "service": "hireos-ai-service" }
```

## 3. Backend on Render

Create a second Render Web Service from the same repo.

Recommended settings:

```text
Name: hireos-backend
Runtime: Node
Root Directory: backend
Build Command: npm ci --include=dev && npm run build
Start Command: npm start
Health Check Path: /api/v1/health
```

Environment variables:

```env
NODE_ENV=production
API_VERSION=v1
FRONTEND_ORIGIN=https://your-vercel-app.vercel.app

SUPABASE_URL=https://your-project-ref.supabase.co
SUPABASE_ANON_KEY=<your-supabase-anon-key>
SUPABASE_SERVICE_ROLE_KEY=<your-supabase-service-role-key>
SUPABASE_STORAGE_BUCKET=resumes

JWT_SECRET=<generate-at-least-32-characters>
JWT_EXPIRES_IN=15m
REFRESH_TOKEN_DAYS=30

AI_SERVICE_URL=https://your-ai-service.onrender.com
AI_SERVICE_API_KEY=<same-value-as-ai-service>
AGENT_SERVICE_API_KEY=<same-value-as-ai-service-agent-service-key>
DIAGNOSTICS_API_KEY=<generate-a-long-random-secret-for-deep-status-checks>
```

After deploy, verify:

```text
https://your-backend.onrender.com/api/v1/health
```

Expected response contains:

```json
{ "success": true, "data": { "status": "ok" } }
```

## 4. Frontend on Vercel

Deploy the `frontend` folder to Vercel.

Recommended settings:

```text
Framework: Next.js
Root Directory: frontend
Build Command: npm run build
```

Environment variable:

```env
NEXT_PUBLIC_API_URL=https://your-backend.onrender.com/api/v1
```

After frontend deploy, go back to Render and update:

```env
FRONTEND_ORIGIN=https://your-vercel-app.vercel.app
CORS_ORIGINS=https://your-vercel-app.vercel.app
```

Then redeploy backend and AI-Service.

## 5. Optional Redis + Celery

Do this after the MVP is deployed and stable.

Add a Render Key Value instance, then set these AI-Service variables:

```env
REDIS_URL=<render-redis-internal-url>
CELERY_BROKER_URL=<render-redis-internal-url>
CELERY_RESULT_BACKEND=<render-redis-internal-url>
```

Add a Render Background Worker:

```text
Runtime: Docker
Dockerfile Path: ./AI-Service/Dockerfile
Docker Context: ./AI-Service
Start Command: celery -A app.queues.celery_app.celery_app worker --loglevel=info
```

Do not enable the worker until backend routes actually enqueue long-running jobs.

## Smoke Test Checklist

Run these after deployment:

1. Backend health: `/api/v1/health`
2. AI-Service health: `/health`
3. Backend system status: `/api/v1/system/status`
4. Backend deep diagnostics: `/api/v1/system/status?deep=true` with header `x-diagnostics-key: <DIAGNOSTICS_API_KEY>`
5. Login from frontend.
6. Upload a resume.
7. Run extraction + analysis.
8. Run AI job matching.
9. Recruiter views applicants.
10. Recruiter runs candidate scoring.
11. Candidate mock interview generation/evaluation.

If AI calls fail, check these first:

- `AI_SERVICE_URL` points to the deployed AI-Service URL, not localhost.
- `AI_SERVICE_API_KEY` is identical in backend and AI-Service.
- `AGENT_SERVICE_API_KEY` is identical in backend and AI-Service for deep-agent backend context tools.
- `BACKEND_INTERNAL_URL` points to `https://your-backend.onrender.com/api/v1/internal/agent`.
- `OPENAI_API_KEY` is set on AI-Service.
- `FRONTEND_ORIGIN` matches the Vercel URL exactly.
- Supabase `resumes` bucket exists.
