# HireOS Codex Instructions

Use these instructions for all work in this workspace.

## Product Goal

Build an industry-level AI hiring platform that combines:

- A job marketplace like Indeed.
- An AI recruiter for companies.
- An AI career coach for candidates.
- A LangGraph agent layer with safe, typed tools.
- Supabase for auth, database, storage, and pgvector search.
- The existing `Agentic-Document-Extraction-PDF` project as the document extraction service.

The two primary users are `candidate` and `recruiter`. The system must keep their permissions, data, workflows, and UI paths separate.

## Required Folder Architecture

Follow this root folder structure for new implementation work:

```text
HireOS/
  frontend/      # Next.js app. Calls backend APIs only.
  backend/       # Node.js API. Owns CRUD, auth-aware business logic, Supabase access, and calls AI-Service.
  AI-Service/    # FastAPI AI services. Owns LLM calls, LangGraph, Celery, Redis, and AI workers.
  AI-Service/Agentic-Document-Extraction-PDF/ # Existing extraction project; integrate as an AI-Service feature.
```

Use these responsibilities strictly:

- `frontend`: Next.js UI, client/server components, forms, dashboards, frontend validation, API client for `backend`.
- `backend`: Node.js API with routes, controllers, services, models/types, middleware, Supabase DB/storage access, and HTTP clients for `AI-Service`.
- `AI-Service`: Python FastAPI service with AI endpoints, LangGraph workflows, OpenAI API calls, prompt/schema logic, Redis queues, Celery workers, and document extraction integration.
- `AI-Service/Agentic-Document-Extraction-PDF`: existing Veridoc codebase. Treat it as an AI feature/service dependency, not the main app backend.

The canonical request flow is:

```text
frontend -> backend -> AI-Service -> LLM / Celery workers / document extraction
```

The frontend must not call `AI-Service` directly. The AI service must not own Supabase CRUD as a primary responsibility. Supabase database access belongs in `backend`; AI-Service returns structured AI results to backend, and backend validates/persists them.

## Engineering Principles

- Prefer clean, typed, small modules over large mixed-responsibility files.
- Use explicit schemas for every agent tool input and output.
- Treat AI output as untrusted until parsed, validated, and persisted.
- Never let an agent directly mutate production data without a typed tool boundary and authorization check.
- Separate extraction, scoring, matching, interview generation, and messaging into independent tools.
- Keep business rules deterministic where possible; use LLMs for language, summarization, classification, and explanation.
- Store evidence and reasons, not only scores.
- Preserve candidate privacy and avoid protected-attribute inference.
- Add tests around scoring, matching, permissions, and document parsing before expanding behavior.

## Required Architecture Direction

Use this high-level shape:

```text
frontend (Next.js)
  Candidate dashboard
  Recruiter dashboard
      |
backend (Node.js API)
  Routes
  Controllers
  Services
  Models/types
  Middleware
  Supabase DB/storage access
  AI-Service HTTP client
      |
AI-Service (FastAPI)
  LangGraph
  OpenAI API calls
  Resume/document extraction
  Scoring and matching AI logic
  Interview generation
  Redis/Celery queues
      |
Supabase is accessed by backend only for normal CRUD
```

## Project Boundaries

- `AI-Service/Agentic-Document-Extraction-PDF/` is the existing Veridoc extraction service. Do not rewrite it casually.
- Root-level planning and agent instructions belong in the root workspace.
- New HireOS app code should be added under `frontend`, `backend`, or `AI-Service` according to the responsibilities above.
- Keep generated experiments, scratch files, and one-off reports out of source unless they are explicitly useful documentation.

## Backend Structure Rules

When creating `backend`, use a clean Node.js API structure. Prefer TypeScript.

```text
backend/
  src/
    config/
      env.ts
      supabase.ts
    routes/
    controllers/
    services/
    models/ or types/
    middleware/
    validators/
    clients/
      aiService.client.ts
    utils/
  tests/
```

Backend rules:

- All Supabase database and storage CRUD goes through backend services.
- Controllers stay thin and delegate to services.
- Services contain business logic.
- Route files only bind URL/method/middleware/controller.
- AI calls go through a dedicated `AI-Service` client module.
- Never put Supabase service-role keys in frontend.

## AI-Service Structure Rules

When creating `AI-Service`, use FastAPI with a service-oriented Python layout.

```text
AI-Service/
  app/
    main.py
    api/
      routes/
    core/
      config.py
      logging.py
    schemas/
    services/
    agents/
    tools/
    workers/
    queues/
    clients/
      openai_client.py
    integrations/
      document_extraction/
  tests/
```

AI-Service rules:

- All LLM calls go through AI-Service.
- Use OpenAI API-compatible clients inside AI-Service only.
- Expose FastAPI endpoints for backend to call.
- Use Redis/Celery for long-running work such as bulk resume parsing, scoring batches, mock interview evaluation, and report generation.
- Return structured JSON only. Backend persists the result.
- Keep document extraction behind an internal service/tool wrapper.

## Data Safety

- Candidate resumes, background checks, tax documents, and offer letters are sensitive.
- Do not add logging that prints full resumes, emails, phone numbers, salaries, identity documents, or extracted private fields.
- Use role-based access control from the beginning.
- Recruiters must only access candidates connected to their company, job, or explicit pipeline.
- Candidates must only access their own private data unless sharing is explicit.

## Agent Tool Rules

Every LangGraph tool must have:

- One purpose.
- A typed input schema.
- A typed output schema.
- Explicit error shape.
- Authorization checks before reading or writing data.
- Tests for happy path and failure path.

Never build a giant `do_everything_agent_tool`. Use atomic tools that the planner can compose.

## Scoring Rules

Candidate scoring must be explainable. A match result must include:

- Overall score.
- Matched requirements.
- Missing requirements.
- Evidence fields from resume/job data.
- Confidence.
- Warnings or review flags.

Do not score protected attributes. Do not infer age, gender, ethnicity, religion, disability, marital status, or other protected characteristics.

## UI Rules

- Build actual product screens, not marketing placeholders.
- Candidate pages and recruiter pages must be visibly distinct in navigation and permissions.
- Dashboards should be dense, practical, and workflow-oriented.
- Use shadcn/ui and Tailwind conventions when the app is created.
- Avoid decorative UI that hides important workflow state.

## Validation Before Completion

For code changes, run the most relevant local checks available. At minimum:

- Typecheck for TypeScript changes.
- Unit tests for logic changes.
- API tests for route/tool changes.
- Manual smoke path for agent workflows when tests are not yet available.

If a check cannot be run, state exactly why.

## Key Documentation

- Root platform plan: `AI_HIRING_PLATFORM_ROADMAP.md`
- AI-Service feature plan: `AI-Service/AI_SERVICE_FEATURES_IMPLEMENTATION_PLAN.md`
- Local Codex skill: `.codex/skills/hireos-ai-platform/SKILL.md`
- Document extraction guide: `AI-Service/Agentic-Document-Extraction-PDF/docs/HIREOS_AI_HIRING_AGENT_GUIDE.md`
