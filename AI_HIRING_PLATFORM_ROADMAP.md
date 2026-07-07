# AI Hiring Platform Roadmap and Agent Blueprint

## Vision

Build **HireOS**, an AI hiring platform that behaves like Indeed with an AI employee working for both sides:

- For candidates, it is an AI career coach.
- For recruiters, it is an AI recruiter and hiring analyst.
- For both sides, it is an agentic workflow system, not a simple chatbot.

The product should help candidates create stronger profiles, find better jobs, prepare for interviews, and plan careers. It should help recruiters parse resumes at scale, rank applicants, explain fit, compare candidates, create shortlists, and generate interview material.

## Core Users

| User | Primary Goal | AI Role |
|---|---|---|
| Candidate | Find suitable jobs and improve employability | Career coach, resume analyst, mock interviewer |
| Recruiter | Find and evaluate best candidates | Resume screener, ranking assistant, interviewer, pipeline analyst |
| Admin | Operate and govern platform | Compliance, analytics, support |

## System Architecture

```text
frontend/ - Next.js frontend
  Public pages
  Candidate dashboard
  Recruiter dashboard
        |
backend/ - Node.js API
  CRUD APIs
  Auth-aware business logic
  Supabase access
  AI-Service HTTP client
        |
AI-Service/ - FastAPI AI runtime
  OpenAI API calls
  LangGraph workflows
  Redis queues
  Celery workers
        |
Specialized AI subgraphs
  Candidate coach graph
  Recruiter screening graph
  Interview graph
  Data and retrieval graph
        |
Typed tools
        |
Supabase
  Auth
  Postgres
  Storage
  pgvector
        |
Document extraction service
  Agentic-Document-Extraction-PDF / Veridoc
```

## Required Repository Structure

The platform must be organized as separate services:

```text
HireOS/
  frontend/
  backend/
  AI-Service/
  AI-Service/Agentic-Document-Extraction-PDF/
```

### `frontend`

Next.js application only.

Responsibilities:

- Candidate dashboard.
- Recruiter dashboard.
- Public pages.
- Forms, tables, chat interfaces, upload UI.
- Calls `backend` APIs only.

The frontend must never call `AI-Service` directly and must never contain Supabase service-role secrets.

### `backend`

Node.js API service for product CRUD and orchestration.

Responsibilities:

- API routes.
- Controllers.
- Services.
- Models/types.
- Validation.
- Auth middleware.
- Supabase database and storage access.
- Calling `AI-Service` FastAPI endpoints.
- Persisting AI results returned by `AI-Service`.

Recommended structure:

```text
backend/
  src/
    config/
      env.ts
      supabase.ts
    routes/
      resumes.routes.ts
      jobs.routes.ts
      applications.routes.ts
      ai.routes.ts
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

### `AI-Service`

Python FastAPI service for every AI operation.

Responsibilities:

- FastAPI endpoints consumed by `backend`.
- OpenAI API calls.
- LangGraph agents and workflows.
- Prompt and schema logic.
- Redis queue integration.
- Celery worker functions.
- Resume parsing, scoring, matching, interview generation, and report generation.
- Wrapping `Agentic-Document-Extraction-PDF` as an internal document extraction feature.

Recommended structure:

```text
AI-Service/
  app/
    main.py
    api/
      routes/
        resumes.py
        scoring.py
        matching.py
        interviews.py
        health.py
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

### `AI-Service/Agentic-Document-Extraction-PDF`

Existing Veridoc extraction system.

Responsibilities:

- Keep existing code stable.
- Integrate through `AI-Service/app/integrations/document_extraction`.
- Use it for resume/document parsing, batch extraction, confidence, provenance, and extraction artifacts.
- Treat it as a resume extraction feature, not as a separate HireOS product.

## Service Communication Rule

Canonical flow:

```text
frontend -> backend -> AI-Service -> OpenAI / Celery / Redis / document extraction
```

Persistence flow:

```text
AI-Service returns structured JSON -> backend validates -> backend writes to Supabase
```

No shortcut flows:

```text
frontend -> AI-Service              # forbidden
AI-Service -> Supabase primary CRUD  # avoid except controlled internal metadata if explicitly designed
frontend -> Supabase service role    # forbidden
```

## Main Product Modules

### Candidate Side

#### 1. Resume Upload and Extraction

Flow:

```text
Candidate uploads PDF/DOCX
  -> Document extractor
  -> Structured resume JSON
  -> Supabase storage and database
  -> Resume analysis starts
```

Store structured data instead of raw resume text:

- Contact
- Skills
- Projects
- Experience
- Education
- Languages
- Certifications
- Achievements
- GitHub
- LinkedIn
- Portfolio

#### 2. Resume Analysis

The AI should return:

- Resume score out of 100.
- ATS compatibility.
- Missing skills.
- Formatting issues.
- Weak bullet points.
- Grammar issues.
- Quantified achievement gaps.
- Concrete rewrite suggestions.

Example feedback:

```text
Weak: Worked on APIs.
Better: Improved FastAPI endpoint latency by 35% by adding caching and query optimization.
```

#### 3. Job Matching Agent

Candidate query examples:

- "Find backend jobs."
- "Remote Python AWS jobs above 100k."
- "Show me junior AI engineer roles where I match at least 70%."

The agent should:

- Search jobs with SQL filters.
- Use vector search for semantic fit.
- Rank jobs.
- Explain match percentage.
- Show missing skills.
- Recommend resume version to use.

#### 4. Interview Question Generator

Generate:

- Technical questions.
- Behavioral questions.
- Company-specific questions.
- System design questions.
- Coding prompts.

Questions should be based on the target role and candidate resume, not generic templates only.

#### 5. Mock Interview

Flow:

```text
AI asks question
Candidate answers
AI evaluates response
AI asks follow-up
Session ends with score and feedback
```

Evaluation dimensions:

- Technical accuracy.
- Clarity.
- Communication.
- Structure.
- Confidence.
- Vocabulary.
- Completeness.

#### 6. Career Advisor

Candidate questions:

- "Should I learn Rust or Go?"
- "What skill should I learn for backend jobs?"
- "Am I ready for senior roles?"

The agent should use:

- Resume data.
- Job market demand from stored jobs.
- Saved jobs.
- Previous applications.
- Interview history.

#### 7. Resume Version Manager

Support multiple resume versions:

- Backend resume.
- Frontend resume.
- ML resume.
- Data analyst resume.

The AI recommends which resume to use for each job.

### Recruiter Side

#### 1. Bulk Resume Parsing

Flow:

```text
Recruiter uploads 50-200 resumes
  -> Batch extraction
  -> Structured candidate profiles
  -> Scoring against a job
  -> Ranked review queue
```

#### 2. Candidate Scoring

Score candidates against job requirements:

- Skills.
- Years of experience.
- Seniority.
- Project relevance.
- Industry/domain fit.
- Education/certifications when required.
- Location/remote constraints.

#### 3. Explainable Fit

Never show only `85%`.

Return:

- Matched skills.
- Missing skills.
- Evidence from resume.
- Years estimate.
- Concerns.
- Interview focus areas.

#### 4. Ranking and Shortlists

Recruiter can generate:

- Top 20.
- Top 10.
- Top 5.
- Interview shortlist.
- Hiring report.

#### 5. Resume-Based Interview Kit

If a candidate claims "built a blockchain wallet", generated questions should include:

- Explain EVM.
- How does wallet signing work?
- Difference between ERC20 and ERC721?
- How did you handle key security?

#### 6. Candidate Comparison

Compare selected candidates across:

- Backend strength.
- Frontend strength.
- Leadership.
- Communication evidence.
- Domain experience.
- Salary expectation.
- Risk factors.

#### 7. AI Recruiter Chat

Recruiter asks:

- "Who has worked with Kubernetes?"
- "Find candidates with FastAPI and AWS."
- "Who is strongest for this backend role?"

Agent searches structured resumes and returns candidates with evidence.

#### 8. Offer Recommendation

Suggest:

- Likely salary band.
- Notice period risk.
- Missing skills.
- Closing risks.
- Interview concerns.

This must be advisory only, with clear uncertainty.

## Required Agent Tools

| Tool | Purpose | Input | Output |
|---|---|---|---|
| `extract_resume_document` | Convert resume PDF/DOCX/image into structured profile | `{ file_id, user_id }` | `{ resume_id, fields, confidence, review_flags }` |
| `analyze_resume` | Score resume quality and produce improvement suggestions | `{ resume_id }` | `{ score, issues, suggestions }` |
| `score_candidate_for_job` | Match one candidate/resume to one job | `{ candidate_id, resume_id, job_id }` | `{ score, breakdown, evidence, concerns }` |
| `match_jobs_to_candidate` | Find jobs for candidate | `{ candidate_id, filters }` | `[{ job_id, score, reasons, missing_skills }]` |
| `search_candidates` | Recruiter semantic and filter search | `{ recruiter_id, job_id?, query, filters }` | `[{ candidate_id, evidence, score }]` |
| `rank_candidates` | Rank applicants for a job | `{ job_id, candidate_ids? }` | `[{ candidate_id, score, reasons, concerns }]` |
| `compare_candidates` | Compare selected candidates | `{ job_id, candidate_ids }` | `{ matrix, summary, recommendation }` |
| `generate_interview_kit` | Build role/candidate-specific questions | `{ candidate_id, job_id, focus_areas }` | `[{ question, rubric, expected_signals }]` |
| `evaluate_interview_response` | Score mock interview answer | `{ session_id, question_id, transcript }` | `{ scores, feedback, next_question_hint }` |
| `generate_outreach_email` | Draft recruiter outreach | `{ candidate_id, job_id, tone }` | `{ subject, body, personalization_evidence }` |
| `database_tool` | Controlled Supabase CRUD | `{ action, table, payload }` | `{ success, data, error }` |
| `analytics_tool` | Hiring funnel and candidate analytics | `{ company_id, date_range, metric }` | `{ metric, series, insights }` |

Every tool must validate input and output with Zod or Pydantic.

Implementation placement:

- Node.js `backend` exposes product endpoints such as `POST /resumes/upload`, `POST /jobs/:id/score-candidates`, and `POST /interviews/generate`.
- Python `AI-Service` exposes internal AI endpoints such as `POST /ai/resumes/extract`, `POST /ai/resumes/analyze`, `POST /ai/jobs/match`, `POST /ai/interviews/generate`.
- `backend` calls those internal endpoints through `clients/aiService.client.ts`.
- `AI-Service` runs Celery tasks for long jobs and returns task IDs/status payloads when work is asynchronous.

## LangGraph Workflow

```text
User message
  -> Planner node
  -> Intent detection
  -> Permission and role check
  -> Tool selection
  -> Tool execution
  -> Result validation
  -> Response synthesizer
  -> UI-ready answer
```

### Candidate Graph

Nodes:

- `candidate_intent_router`
- `resume_parser_node`
- `resume_analyzer_node`
- `job_match_node`
- `mock_interview_node`
- `career_advisor_node`
- `candidate_response_node`

### Recruiter Graph

Nodes:

- `recruiter_intent_router`
- `batch_resume_parser_node`
- `candidate_scoring_node`
- `candidate_search_node`
- `shortlist_node`
- `interview_kit_node`
- `recruiter_response_node`

### Data Graph

Nodes:

- `auth_context_node`
- `database_read_node`
- `database_write_node`
- `vector_search_node`
- `audit_log_node`

## Database Model

Minimum tables:

- `users`
- `companies`
- `company_members`
- `candidate_profiles`
- `recruiter_profiles`
- `jobs`
- `applications`
- `resumes`
- `resume_versions`
- `resume_scores`
- `candidate_job_scores`
- `interview_questions`
- `mock_interviews`
- `conversations`
- `saved_jobs`
- `notifications`
- `skills`
- `documents`
- `document_extractions`
- `audit_logs`

Use Supabase Auth for identity and Postgres Row Level Security for access control.

### Vector Search

Use pgvector embeddings for:

- Resume profile text.
- Job requirements.
- Candidate projects.
- Interview transcripts.

Use hybrid search:

```text
SQL filters first
  role, location, salary, experience, remote, company
Vector ranking second
  semantic skill and role match
Deterministic re-ranker third
  must-have requirements, missing skills, policy rules
```

## Installed External Codex Skills

These skills were installed into:

```text
C:\Users\Zarnab\.agents\skills
```

Use them with the local HireOS skill when implementing this project. The Skills CLI may print `PromptScript does not support global skill installation`; the Codex-compatible copy still lands in `.agents\skills`.

| Installed skill | Source | Use for |
|---|---|---|
| `vercel-react-best-practices` | `vercel-labs/agent-skills` | React and Next.js implementation quality |
| `web-design-guidelines` | `vercel-labs/agent-skills` | Candidate/recruiter dashboard UX and visual polish |
| `shadcn` | `shadcn/ui` | shadcn/ui components and frontend conventions |
| `nextjs` | `bobmatnyc/claude-mpm-skills` | Next.js frontend architecture |
| `typescript-core` | `bobmatnyc/claude-mpm-skills` | TypeScript correctness across frontend/backend |
| `zod` | `bobmatnyc/claude-mpm-skills` | Backend and frontend schema validation |
| `nodejs-backend` | `bobmatnyc/claude-mpm-skills` | Node.js backend structure and CRUD APIs |
| `api-design-patterns` | `bobmatnyc/claude-mpm-skills` | Clean API route/controller/service contracts |
| `supabase` | `supabase/agent-skills` | Supabase Auth, client usage, storage, and app integration |
| `supabase-postgres-best-practices` | `supabase/agent-skills` | Postgres, RLS, migrations, and pgvector planning |
| `fastapi-local-dev` | `bobmatnyc/claude-mpm-skills` | FastAPI AI-Service implementation |
| `pydantic` | `bobmatnyc/claude-mpm-skills` | AI-Service request/response schemas |
| `celery` | `bobmatnyc/claude-mpm-skills` | Redis/Celery queues and background AI jobs |
| `langgraph` | `bobmatnyc/claude-mpm-skills` | Agent graphs, state routing, and tool orchestration |
| `openai-api` | `secondsky/claude-skills` | OpenAI API client usage inside AI-Service |
| `webapp-testing` | `bobmatnyc/claude-mpm-skills` | Frontend and product workflow tests |
| `test-driven-development` | `bobmatnyc/claude-mpm-skills` | Test-first implementation discipline |
| `systematic-debugging` | `bobmatnyc/claude-mpm-skills` | Debugging regressions and production bugs |
| `code-quality` | `bobmatnyc/claude-mpm-skills` | Clean code, maintainability, and refactoring |
| `verification-before-completion` | `bobmatnyc/claude-mpm-skills` | Completion checks before reporting work done |
| `find-skills` | existing local skill | Discover more skills later |

When implementing a feature, use the smallest relevant set. Examples:

- Frontend dashboard: `hireos-ai-platform`, `nextjs`, `vercel-react-best-practices`, `web-design-guidelines`, `shadcn`, `typescript-core`, `webapp-testing`.
- Backend CRUD API: `hireos-ai-platform`, `nodejs-backend`, `api-design-patterns`, `typescript-core`, `zod`, `supabase`, `supabase-postgres-best-practices`, `test-driven-development`.
- AI-Service endpoint: `hireos-ai-platform`, `fastapi-local-dev`, `pydantic`, `openai-api`, `langgraph`, `celery`, `test-driven-development`.
- Debugging: `systematic-debugging`, `code-quality`, `verification-before-completion`.

## Local Project Skill

A local project skill is included at:

```text
.codex/skills/hireos-ai-platform/SKILL.md
```

Use it when asking Codex to plan or implement:

- Candidate dashboard features.
- Recruiter dashboard features.
- LangGraph tools.
- Supabase schema and RLS.
- Resume extraction integration.
- Job matching.
- Interview generation.
- Candidate ranking.

## Feature Roadmap

### Phase 0: Project Foundation

- Decide monorepo structure.
- Create `frontend`, `backend`, and `AI-Service` as separate service folders.
- Create Next.js app.
- Create Node.js backend scaffold with route/controller/service/model/config structure.
- Create FastAPI AI-Service scaffold with api/services/agents/tools/workers structure.
- Add Tailwind and shadcn/ui.
- Add Supabase client/server integration.
- Define database migrations.
- Add authentication and role routing.
- Add root coding standards and CI checks.

### Phase 1: Document Extraction Integration

- Use `Agentic-Document-Extraction-PDF` as an AI-Service document extraction feature.
- Add `AI-Service` FastAPI endpoint for document extraction.
- Add `backend` AI-Service client function for document extraction.
- Add document upload flow.
- Store raw documents in Supabase Storage.
- Store extraction JSON in `document_extractions`.
- Normalize resume extraction into `resumes`.
- Add review flags for low confidence fields.

### Phase 2: Candidate MVP

- Candidate dashboard.
- Resume upload and parsed profile view.
- Resume analysis score.
- Resume improvement suggestions.
- Job search and saved jobs.
- Job match explanations.

### Phase 3: Recruiter MVP

- Recruiter dashboard.
- Company and job creation.
- Applicant list.
- Bulk resume upload.
- Candidate scoring against a job.
- Ranked candidate list.
- Explainable score details.

### Phase 4: Agent Runtime

- Build LangGraph planner.
- Add candidate graph.
- Add recruiter graph.
- Add typed tool registry.
- Add conversation persistence.
- Add audit logs for tool calls.
- Add permission checks inside every tool.

### Phase 5: Interview System

- Interview question generator.
- Candidate-specific interview kit.
- Mock interview chat.
- Response evaluation.
- Recruiter interview packet export.

### Phase 6: Semantic Search and Matching

- Add embeddings.
- Add pgvector indexes.
- Add hybrid search.
- Add skill taxonomy.
- Add missing-skill and skill-gap engine.
- Add duplicate candidate detection.

### Phase 7: Production Hardening

- RLS policy audit.
- Rate limits.
- Background jobs.
- Queue retries.
- Observability.
- Error envelopes.
- E2E tests.
- Data retention controls.
- Privacy and compliance review.

### Phase 8: Advanced Features

- Cover letter generator.
- Job description optimizer.
- Recruiter outreach generator.
- Interview scheduling assistant.
- Team notes and collaboration.
- Pipeline stages.
- Analytics dashboard.
- Salary and offer recommendation.

## Industry-Level Build Guidelines

- Start with database and permissions before adding AI complexity.
- Keep UI flows simple until the data model is correct.
- Build one vertical path end to end before adding every feature.
- Prefer deterministic scoring plus LLM explanations over pure LLM scoring.
- Add human review for sensitive and low-confidence outputs.
- Keep every score explainable and auditable.
- Keep candidate and recruiter data isolated.
- Do not use AI to infer or rank based on protected traits.

## First Vertical Slice

Build this first:

```text
Candidate signs up
  -> uploads resume
  -> extraction service parses resume
  -> structured resume saved
  -> resume score generated
  -> candidate sees profile and suggestions
Recruiter signs up
  -> creates job
  -> views candidates
  -> scores one candidate against job
  -> sees explanation
```

This proves the whole platform foundation without building every advanced feature at once.
