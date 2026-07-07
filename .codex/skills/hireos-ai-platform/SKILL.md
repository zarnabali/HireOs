---
name: hireos-ai-platform
description: Build and maintain the HireOS AI hiring platform. Use when Codex works on the required frontend/backend/AI-Service architecture, candidate or recruiter dashboards, Node.js backend CRUD APIs, Supabase schema or RLS, FastAPI AI services, LangGraph agents and tools, Redis/Celery workers, OpenAI API calls, resume extraction integration, job matching, resume scoring, interview generation, candidate ranking, AI recruiter chat, career coach workflows, or project roadmap decisions for this workspace.
---

# HireOS AI Platform

Use this skill for HireOS product architecture and implementation work.

## Core Workflow

1. Read `AGENTS.md` at the workspace root before making design or code changes.
2. Read `AI_HIRING_PLATFORM_ROADMAP.md` when planning features, schemas, agent tools, or phases.
3. Read `references/service-architecture.md` before creating or moving service code.
4. Read `AI-Service/AI_SERVICE_FEATURES_IMPLEMENTATION_PLAN.md` before implementing any AI-Service feature.
5. Read `AI-Service/Agentic-Document-Extraction-PDF/docs/HIREOS_AI_HIRING_AGENT_GUIDE.md` before changing document extraction integration.
6. Keep candidate and recruiter workflows separate by route, permission, data access, and UI state.
7. Implement agent behavior through typed tools, not free-form hidden database access.
8. Add tests around data permissions, scoring logic, matching logic, API clients, queue jobs, and tool schemas.

## Use Installed Skills

Load additional installed skills when their area is involved:

- Frontend: `nextjs`, `vercel-react-best-practices`, `web-design-guidelines`, `shadcn`, `typescript-core`, `webapp-testing`.
- Backend: `nodejs-backend`, `api-design-patterns`, `typescript-core`, `zod`, `supabase`, `supabase-postgres-best-practices`.
- AI-Service: `fastapi-local-dev`, `pydantic`, `openai-api`, `langgraph`, `celery`.
- Quality: `test-driven-development`, `systematic-debugging`, `code-quality`, `verification-before-completion`.

Installed skill location:

```text
C:\Users\Zarnab\.agents\skills
```

## Architecture Rules

- Use `frontend/` for the Next.js product UI. It calls `backend` only.
- Use `backend/` for Node.js CRUD APIs, Supabase database/storage access, business logic, controllers, services, routes, models/types, and AI-Service HTTP calls.
- Use `AI-Service/` for Python FastAPI AI endpoints, LangGraph, OpenAI API calls, Redis, Celery, AI workers, and document extraction wrappers.
- Use Supabase for auth, Postgres, storage, and pgvector. Normal CRUD access belongs in `backend`.
- Use the existing document extraction project as an AI-Service feature, not as copied code.
- Use Zod or Pydantic schemas at every tool boundary.
- Store raw AI outputs only as debug/audit artifacts; store normalized domain objects for product logic.
- Store evidence, confidence, and review flags with every score or recommendation.

Canonical flow:

```text
frontend -> backend -> AI-Service -> OpenAI / Celery / Redis / document extraction
```

Never implement `frontend -> AI-Service` direct calls.

## Agent Tool Rules

Every tool must be atomic:

- `extract_resume_document`
- `analyze_resume`
- `score_candidate_for_job`
- `match_jobs_to_candidate`
- `search_candidates`
- `rank_candidates`
- `compare_candidates`
- `generate_interview_kit`
- `evaluate_interview_response`
- `generate_outreach_email`
- `database_tool`
- `analytics_tool`

Each tool must define:

- Input schema.
- Output schema.
- Auth context.
- Allowed roles.
- Error envelope.
- Tests.

## Safety Rules

- Do not infer protected attributes.
- Do not rank candidates based on protected classes.
- Do not log full resumes or private candidate fields.
- Do not let recruiter users access candidate documents outside their company/job/application scope.
- Route sensitive, low-confidence, or adverse outputs to human review.

## Reference Routing

- For feature planning, read `references/features.md`.
- For agent/tool design, read `references/agent-tools.md`.
- For database planning, read `references/database.md`.
- For folder and service boundaries, read `references/service-architecture.md`.
