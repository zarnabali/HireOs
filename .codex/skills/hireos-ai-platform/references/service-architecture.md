# HireOS Service Architecture Reference

## Root Folders

```text
HireOS/
  frontend/
  backend/
  AI-Service/
    Agentic-Document-Extraction-PDF/
```

## Request Flow

```text
frontend -> backend -> AI-Service
```

The frontend calls backend APIs only. The backend calls AI-Service FastAPI endpoints when an AI operation is needed. AI-Service talks to OpenAI-compatible LLM APIs, Redis, Celery workers, and the document extraction integration.

## `frontend`

Use Next.js.

Responsibilities:

- Candidate UI.
- Recruiter UI.
- Upload screens.
- Chat screens.
- Dashboards.
- API client for backend.

Forbidden:

- Direct calls to AI-Service.
- Supabase service-role access.
- Business-critical scoring or matching logic.

## `backend`

Use Node.js, preferably TypeScript.

Recommended structure:

```text
backend/
  src/
    config/
    routes/
    controllers/
    services/
    models/
    middleware/
    validators/
    clients/
      aiService.client.ts
    utils/
  tests/
```

Responsibilities:

- Product CRUD APIs.
- Supabase database and storage access.
- Auth and role checks.
- Candidate/recruiter business logic.
- Calls to AI-Service.
- Persistence of AI-Service results.

## `AI-Service`

Use Python FastAPI.

Recommended structure:

```text
AI-Service/
  app/
    main.py
    api/routes/
    core/
    schemas/
    services/
    agents/
    tools/
    workers/
    queues/
    clients/
    integrations/document_extraction/
  tests/
```

Responsibilities:

- LLM calls via OpenAI API-compatible clients.
- LangGraph workflows.
- FastAPI AI endpoints.
- Redis queue integration.
- Celery worker functions.
- Resume extraction, analysis, matching, scoring, interview generation, and reports.
- Integration wrapper around `AI-Service/Agentic-Document-Extraction-PDF`.

## Persistence Rule

AI-Service returns structured JSON. Backend validates and persists that result in Supabase.

Avoid letting AI-Service own product CRUD. Keep database ownership centralized in backend unless a specific internal AI metadata table is deliberately designed.
