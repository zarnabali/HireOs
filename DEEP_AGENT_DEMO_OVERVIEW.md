# HireOS Deep Agent Demo Overview

This document is a quick presentation guide for the HireOS deep-agent implementation. It explains what the product does, how the LangGraph deep agent works, how memory and context offloading are implemented, and where the important code lives.

## 1. Project Summary

HireOS is an AI hiring platform with two user types:

- Candidate: uses HireOS as an AI career coach for resumes, job matching, readiness, interview prep, and career roadmaps.
- Recruiter: uses HireOS as an AI recruiter for job/application insight, candidate scoring, shortlisting, applicant comparison, and interview kit generation.

The application is intentionally split into three services:

```text
frontend -> backend -> AI-Service -> LLM / LangGraph / AI tools
```

- `frontend/`: Next.js UI. Calls the backend only.
- `backend/`: Express/Node API. Owns auth, Supabase CRUD, scoped context, persistence, and AI-Service calls.
- `AI-Service/`: FastAPI service. Owns LangGraph, AI tools, LLM calls, scoring, matching, interview generation, and document extraction wrappers.

## 2. Demo Script

Use this order for a short demo:

1. Candidate resume intelligence
   - Upload or open a parsed resume.
   - Show extracted structured resume fields: skills, experience, education, projects.
   - Show resume analysis and score.

2. Candidate AI coach
   - Ask: `Am I ready for senior backend roles?`
   - Ask: `Find backend engineering jobs matching my skills.`
   - Ask: `Make me a 1 month roadmap for the missing skills.`
   - Show that the frontend displays a graph of the agent run, tools used, and structured response.

3. Candidate job matching
   - Go to Jobs.
   - Run AI job match.
   - Explain that the job matcher uses the candidate primary resume, available jobs, and evidence-based scoring.

4. Recruiter AI assistant
   - Ask: `Which jobs have the maximum applicants?`
   - Ask: `Show me the strongest applicants for my open jobs.`
   - Ask: `Generate interview kit for Full Stack AI Product Engineer at Zikra Infortech.`
   - Show recruiter-specific context: company jobs, applicants, resumes, scores, and interview questions.

5. Deep-agent trace
   - Show the right-side or bottom graph panel.
   - Explain that each answer includes `plan`, `trace`, `contextSummary`, `confidence`, and `uiPayload`.

## 3. What Makes This a Deep Agent Harness

This is not just a direct LLM wrapper. The deep agent has:

- A LangGraph state machine.
- A root planner node.
- Candidate and recruiter context-loading nodes.
- Memory loading and memory writing nodes.
- Typed request/response schemas.
- Tool boundaries for resume analysis, job matching, candidate scoring, interview generation, and backend context access.
- Trace events for frontend visualization.
- Context compaction to avoid sending oversized resume/job/applicant payloads.
- Backend-scoped data access so the AI-Service does not directly query Supabase.

Core implementation:

- LangGraph harness: `AI-Service/app/deep_agents/graph.py`
- State schema: `AI-Service/app/deep_agents/state.py`
- Request/response schemas: `AI-Service/app/deep_agents/schemas.py`
- Deep-agent tools: `AI-Service/app/deep_agents/tools.py`
- Context offloading: `AI-Service/app/deep_agents/context_offloading.py`
- Backend internal agent client: `AI-Service/app/clients/backend_agent_client.py`
- FastAPI deep-agent route: `AI-Service/app/api/routes/deep_agent.py`

## 4. Deep Agent Workflow

The graph is built in `HireOSDeepAgent._build_graph()` inside `AI-Service/app/deep_agents/graph.py`.

The main graph flow is:

```text
intake
  -> load_memory
  -> planner
  -> candidate_context or recruiter_context
  -> job_context
  -> feature node
  -> final_answer
  -> memory_write
  -> END
```

Important graph nodes:

- `intake`: starts the run and records the first event.
- `load_memory`: loads recent agent memories from backend or request context.
- `planner`: detects intent, creates the goal, creates a task instruction, and builds the plan.
- `candidate_context`: loads candidate profile, primary resume, applications, and available jobs.
- `recruiter_context`: loads recruiter profile, companies, jobs, applicants, and applicant resumes.
- `job_context`: loads a selected job if the request contains a job id or target job context.
- `candidate_roadmap`: creates learning roadmaps from resume, job gaps, and memory.
- `candidate_job_match`: ranks available jobs against the candidate resume.
- `candidate_readiness`: checks senior-readiness and role-fit evidence.
- `recruiter_shortlist`: scores applicants for a job and prepares shortlist.
- `recruiter_interview`: generates role-specific interview kits for candidate/job context.
- `final_answer`: converts tool output into UI-ready response.
- `memory_write`: saves a compact memory and run metadata.

## 5. Candidate Deep Agent Features

### 5.1 Candidate Career Coach

Where it appears:

- `frontend/src/app/(candidate)/ai-coach/page.tsx`

What it does:

- Answers career questions using the candidate profile, primary resume, applications, jobs, and memory.
- Can answer readiness questions, roadmap requests, job-fit requests, job-gap questions, cover-letter prompts, and concept explanations.

Backend path:

```text
frontend aiApi.deepAgentChat
-> POST /api/v1/ai/deep-agent/chat
-> AiController.deepAgentChat
-> AiOrchestrationService.deepAgentChat
-> AI-Service /ai/deep-agent/chat
-> HireOSDeepAgent.run()
```

Key files:

- Frontend page: `frontend/src/app/(candidate)/ai-coach/page.tsx`
- API client: `frontend/src/lib/api/ai.ts`
- Backend route: `backend/src/routes/ai.routes.ts`
- Backend controller: `backend/src/controllers/ai.controller.ts`
- Backend orchestration: `backend/src/services/ai-orchestration.service.ts`
- AI graph: `AI-Service/app/deep_agents/graph.py`

### 5.2 Candidate Job Matcher

Where it appears:

- `frontend/src/app/(candidate)/jobs/page.tsx`

What it does:

- Uses the candidate primary resume and all open jobs.
- Scores jobs using evidence: matched skills, missing skills, reasons, and confidence.
- Supports best-fit, least-fit, all jobs, and category-specific searches.

Important implementation:

- Feature wrapper: `HireOSDeepAgent.run_job_match_feature()` in `AI-Service/app/deep_agents/graph.py`
- Tool call: `DeepAgentTools.match_jobs()` in `AI-Service/app/deep_agents/tools.py`
- Scoring service: `AI-Service/app/services/job_matcher_service.py`

### 5.3 Candidate Readiness

What it does:

- Answers questions like `Am I ready for senior-level roles?`
- Compares resume evidence, job requirements, senior signals, system design, ownership, API architecture, database design, and distributed systems.

Important implementation:

- Node: `_candidate_readiness_node()` in `AI-Service/app/deep_agents/graph.py`
- Payload builder: `_build_readiness_payload()` in `AI-Service/app/deep_agents/graph.py`

### 5.4 Candidate Roadmap

What it does:

- Builds a structured learning roadmap.
- Uses the current prompt, recent memory, candidate resume, job requirements, and missing skills.
- Supports follow-ups like `make me a roadmap for the above skills`.

Important implementation:

- Node: `_candidate_roadmap_node()` in `AI-Service/app/deep_agents/graph.py`
- Root instruction builder: `_root_task_instruction()` in `AI-Service/app/deep_agents/graph.py`
- Memory extraction helpers: `_memory_context_items()`, `_local_context_memories()`, `_roadmap_focus_from_recent_memory()`

## 6. Recruiter Deep Agent Features

### 6.1 Recruiter Hiring Assistant Chat

Where it appears:

- `frontend/src/app/recruiter/ai-recruiter/page.tsx`

What it does:

- Answers recruiter questions using scoped company jobs and applicants.
- Can list jobs with applicants, find most-applied roles, show strongest applicants, identify missing skills, score applicant-job pairs, and generate interview kits.

Important implementation:

- Recruiter context node: `_recruiter_context_node()` in `AI-Service/app/deep_agents/graph.py`
- Recruiter structured answer routing: `_recruiter_structured_payload()` in `AI-Service/app/deep_agents/graph.py`
- Recruiter general answer fallback: `_recruiter_general_answer()` in `AI-Service/app/deep_agents/graph.py`

### 6.2 Recruiter Applicant Scoring

What it does:

- Scores applicants against job requirements.
- Returns score, matched requirements, missing requirements, concerns, and interview focus.

Important implementation:

- Candidate scorer tool: `DeepAgentTools.score_candidates()` in `AI-Service/app/deep_agents/tools.py`
- Candidate scorer service: `AI-Service/app/services/candidate_scorer_service.py`
- All-applicant score payload: `_recruiter_all_applicant_scores_payload()` in `AI-Service/app/deep_agents/graph.py`
- Single applicant insight: `_recruiter_applicant_insight_payload()` in `AI-Service/app/deep_agents/graph.py`

Backend note:

- Recruiter context now enriches applications with candidate primary resumes when an application does not have a direct `resume_id`.
- This is implemented in `AgentContextService.enrichApplicationsWithPrimaryResumes()` inside `backend/src/services/agent-context.service.ts`.

### 6.3 Recruiter Shortlist Generator

What it does:

- Selects a job, loads authorized applicants, scores them, ranks them, and returns a shortlist.
- If no job is selected, it can use the most active job.

Important implementation:

- Node: `_recruiter_shortlist_node()` in `AI-Service/app/deep_agents/graph.py`
- Applicant loader: `DeepAgentTools.load_job_applicants()` in `AI-Service/app/deep_agents/tools.py`
- Backend route for applicant context: `backend/src/routes/internal-agent.routes.ts`
- Backend context service: `AgentContextService.getJobApplicants()` in `backend/src/services/agent-context.service.ts`

### 6.4 Recruiter Interview Kit Generator

What it does:

- Generates interview questions for a selected role and candidate evidence.
- Uses job requirements, candidate resume, missing skills, matched skills, and focus areas.
- Returns a structured `interview_kit` payload with questions, difficulty, skill tested, rubric, and expected signals.

Important implementation:

- Node: `_recruiter_interview_node()` in `AI-Service/app/deep_agents/graph.py`
- Target selector: `_recruiter_interview_target()` in `AI-Service/app/deep_agents/graph.py`
- Interview normalization: `_normalized_interview_kit()` in `AI-Service/app/deep_agents/graph.py`
- Interview service: `AI-Service/app/services/interview_service.py`
- Frontend renderer: `frontend/src/components/ai/DeepAgentTrace.tsx`

## 7. Backend Perspective

### 7.1 Public Backend AI Route

Deep-agent chat enters the backend through:

- `backend/src/routes/ai.routes.ts`

Main route:

```text
POST /api/v1/ai/deep-agent/chat
```

This route uses:

- `authenticate` middleware to require a logged-in user.
- `validateRequest` middleware to validate the request body.
- `AiController.deepAgentChat()` to call the service layer.

### 7.2 Backend Orchestration Layer

Implemented in:

- `backend/src/services/ai-orchestration.service.ts`

The backend does the following before calling AI-Service:

1. Builds a memory key from `userId`, `role`, and `threadId`.
2. Loads cached in-memory memories.
3. Loads persisted memories from Supabase via `AgentContextService.getMemories()`.
4. Loads user-scoped context:
   - candidate context for candidates
   - recruiter context for recruiters/admins
5. Calls AI-Service through `AiServiceClient.deepAgentChat()`.
6. Persists a compact memory summary after the response.

### 7.3 Backend Internal Agent Routes

The AI-Service can call scoped backend context routes through:

- `backend/src/routes/internal-agent.routes.ts`

Internal routes include:

```text
GET  /api/v1/internal/agent/context/candidate/:userId
GET  /api/v1/internal/agent/context/recruiter/:userId
GET  /api/v1/internal/agent/context/jobs/:jobId
GET  /api/v1/internal/agent/context/jobs/:jobId/applicants
GET  /api/v1/internal/agent/memory/:userId
POST /api/v1/internal/agent/events
POST /api/v1/internal/agent/runs
POST /api/v1/internal/agent/memory
```

These are not public user routes. They are protected by the internal agent middleware.

### 7.4 Internal Agent Middleware

Implemented in:

- `backend/src/middleware/internalAgent.middleware.ts`

It checks:

```text
x-agent-service-key
```

against:

```text
AGENT_SERVICE_API_KEY or AI_SERVICE_API_KEY
```

This lets the AI-Service fetch context and persist events without using normal user JWTs, while still preventing unauthenticated access.

### 7.5 Supabase Persistence

Implemented in:

- `backend/src/services/agent-context.service.ts`

Tables used:

- `agent_runs`: stores run metadata and final response metadata.
- `agent_events`: stores trace events emitted by graph nodes.
- `agent_memories`: stores compact memories for follow-up context.
- `agent_threads` and `agent_artifacts`: included in clear-history cleanup if present.

Migration path:

- `backend/supabase/migrations/20260712120000_agent_deep_harness_tables.sql`

## 8. AI-Service Perspective

### 8.1 FastAPI Route

Implemented in:

- `AI-Service/app/api/routes/deep_agent.py`

Route:

```text
POST /ai/deep-agent/chat
```

This route:

- Requires AI-Service API key via `require_api_key`.
- Validates request with `DeepAgentChatRequest`.
- Calls `HireOSDeepAgent().run(payload)`.
- Returns `DeepAgentChatResponse`.

### 8.2 Backend Context Client

Implemented in:

- `AI-Service/app/clients/backend_agent_client.py`

This client calls backend internal routes using:

```text
x-agent-service-key
```

It provides:

- `get_candidate_context()`
- `get_recruiter_context()`
- `get_job_detail()`
- `get_job_applicants()`
- `get_memories()`
- `save_event()`
- `save_run()`
- `save_memory()`

### 8.3 Tool Layer

Implemented in:

- `AI-Service/app/deep_agents/tools.py`

The deep agent does not directly query Supabase. It calls tools:

- `load_candidate_context`
- `load_recruiter_context`
- `load_memory`
- `load_job`
- `load_job_applicants`
- `analyze_resume`
- `match_jobs`
- `score_candidates`
- `generate_interview`
- `save_event`
- `save_run`
- `save_memory`

This keeps the agent harness clean and testable.

## 9. Memory Implementation

Memory exists in three layers:

### 9.1 Frontend Local Memory

Implemented in:

- `frontend/src/lib/hooks/usePersistentAgentChat.ts`

What it does:

- Stores chat messages and latest structured agent run in `localStorage`.
- Keeps the latest structured result visible even after follow-up messages.
- Builds lightweight context from recent messages via `buildLocalAgentContext()`.
- Summarizes structured agent runs via `summarizeAgentRunForContext()`.

This helps follow-up prompts like:

```text
make me a roadmap for the above skills
which jobs from the above list should I apply to?
```

### 9.2 Backend Memory Cache and Persistence

Implemented in:

- `backend/src/services/ai-orchestration.service.ts`
- `backend/src/services/agent-context.service.ts`

What it does:

- Maintains a short in-memory cache per `userId:role:threadId`.
- Loads persisted memories from `agent_memories`.
- Sends recent memories to AI-Service in the deep-agent request.
- Persists a compact memory after each response.

Memory content includes:

- intent
- goal
- render type
- short answer
- UI summary

### 9.3 AI-Service Graph Memory

Implemented in:

- `_load_memory_node()` in `AI-Service/app/deep_agents/graph.py`
- `_memory_write_node()` in `AI-Service/app/deep_agents/graph.py`

What it does:

- Loads memory before planning.
- Uses memory in root task instruction and follow-up interpretation.
- Saves compact memory after final answer.

The final response itself is intentionally persisted in compact form through `_persisted_final_response()` so bulky evidence is not stored repeatedly.

## 10. Summarization and Context Offloading

Implemented in:

- `AI-Service/app/deep_agents/context_offloading.py`

Main function:

```python
compact_context(value) -> (compacted_context, summary)
```

Why it exists:

- Recruiter context can include many jobs and applicants.
- Candidate context can include resumes, applications, jobs, and prior structured outputs.
- Sending everything to every graph node would waste tokens and confuse the model.

Rules:

- If context text is below `MAX_CONTEXT_CHARS`, keep it.
- If context is too large, create a compact object:
  - `summary`
  - `keys`
  - `offloaded: true`
  - preserved tool-safe fields

Preserved fields include:

- candidate profile
- primary resume compact fields
- available jobs or recruiter jobs
- applicant list, capped
- request context

The summary is shown in the frontend as `contextSummary`, for example:

```text
Resume skills: Python, FastAPI, AWS | Jobs in context: 38
```

## 11. Frontend Deep-Agent Visualization

Implemented in:

- `frontend/src/components/ai/DeepAgentTrace.tsx`

The frontend renders:

- intent
- context summary
- confidence
- graph nodes
- plan
- events
- structured payloads

Supported structured payload render types include:

- `roadmap`
- `job_matches`
- `shortlist`
- `interview_kit`
- recruiter job summaries
- recruiter applicant summaries
- recruiter skill gaps

Candidate chat page:

- `frontend/src/app/(candidate)/ai-coach/page.tsx`

Recruiter chat page:

- `frontend/src/app/recruiter/ai-recruiter/page.tsx`

## 12. Harness Principles Used

### 12.1 Typed Boundaries

Pydantic models define deep-agent request and response:

- `AI-Service/app/deep_agents/schemas.py`

TypeScript/Zod validators define backend request validation:

- `backend/src/validators/ai.validators.ts`

### 12.2 Tool Isolation

The root agent does not freely mutate the database.

All external actions are tool calls:

- load context
- score candidates
- match jobs
- generate interview questions
- save memory
- save run

Tool layer:

- `AI-Service/app/deep_agents/tools.py`

### 12.3 Backend-Owned Authorization

Supabase reads and writes stay in the backend.

The AI-Service requests scoped context through internal routes. The backend enforces:

- user role checks
- recruiter company scope
- candidate ownership
- job access rules

Key files:

- `backend/src/services/agent-context.service.ts`
- `backend/src/middleware/internalAgent.middleware.ts`
- `backend/src/routes/internal-agent.routes.ts`

### 12.4 Explainability

Every deep-agent response can include:

- `plan`
- `trace`
- `contextSummary`
- `confidence`
- structured `uiPayload`

The frontend shows this through:

- `frontend/src/components/ai/DeepAgentTrace.tsx`

### 12.5 Context Minimization

Large contexts are compacted before tool use.

Implemented in:

- `AI-Service/app/deep_agents/context_offloading.py`

### 12.6 Safe Persistence

The agent persists compact summaries, not full bulky tool payloads.

Implemented in:

- `_persisted_final_response()` in `AI-Service/app/deep_agents/graph.py`
- `persistDeepAgentMemory()` in `backend/src/services/ai-orchestration.service.ts`

## 13. File Path Cheat Sheet

### Frontend

```text
frontend/src/app/(candidate)/ai-coach/page.tsx
frontend/src/app/(candidate)/jobs/page.tsx
frontend/src/app/(candidate)/mock-interview/page.tsx
frontend/src/app/recruiter/ai-recruiter/page.tsx
frontend/src/app/recruiter/interviews/page.tsx
frontend/src/components/ai/DeepAgentTrace.tsx
frontend/src/lib/api/ai.ts
frontend/src/lib/hooks/usePersistentAgentChat.ts
```

### Backend

```text
backend/src/routes/ai.routes.ts
backend/src/controllers/ai.controller.ts
backend/src/services/ai-orchestration.service.ts
backend/src/services/agent-context.service.ts
backend/src/clients/aiService.client.ts
backend/src/routes/internal-agent.routes.ts
backend/src/middleware/internalAgent.middleware.ts
backend/src/validators/ai.validators.ts
backend/supabase/migrations/20260712120000_agent_deep_harness_tables.sql
```

### AI-Service

```text
AI-Service/app/api/routes/deep_agent.py
AI-Service/app/deep_agents/graph.py
AI-Service/app/deep_agents/state.py
AI-Service/app/deep_agents/schemas.py
AI-Service/app/deep_agents/tools.py
AI-Service/app/deep_agents/context_offloading.py
AI-Service/app/deep_agents/events.py
AI-Service/app/clients/backend_agent_client.py
AI-Service/app/services/job_matcher_service.py
AI-Service/app/services/candidate_scorer_service.py
AI-Service/app/services/interview_service.py
AI-Service/app/services/resume_analyzer_service.py
```

## 14. How to Explain It in an Interview

Short explanation:

> HireOS uses a LangGraph deep-agent harness instead of a plain chatbot. The frontend sends a user message to the backend. The backend attaches authenticated, role-scoped context from Supabase and recent memory, then calls the FastAPI AI-Service. The AI-Service runs a LangGraph workflow: intake, memory, planner, context loader, feature node, final answer, and memory write. Each node emits trace events, and the frontend renders the graph so users can see how the answer was produced.

Backend explanation:

> The backend owns Supabase access. The AI-Service cannot freely query the database. It uses internal backend routes protected by `x-agent-service-key`, and those routes enforce candidate/recruiter scope. This gives the agent useful tools without giving it uncontrolled database access.

Memory explanation:

> Memory is compact and layered. The frontend stores recent chat and structured outputs in localStorage, the backend stores compact memories in Supabase, and AI-Service loads recent memories before planning. Large context is summarized and offloaded so the agent receives only the fields needed for the current task.

Harness explanation:

> The harness has typed schemas, explicit tools, authorization boundaries, context compaction, trace events, confidence scores, review flags, and structured UI payloads. That makes it more reliable and explainable than a generic LLM chat endpoint.

## 15. Current Limitations to Mention Honestly

- Some AI features are synchronous today. Redis/Celery exists as the future background-job path for bulk parsing and scoring, but the current MVP routes work through FastAPI service classes.
- The agent is still improving in natural-language intent interpretation, especially recruiter chat edge cases.
- Candidate and recruiter datasets are demo-sized.
- The frontend graph shows operational trace events, not hidden chain-of-thought reasoning.

## 16. Best Demo Questions

Candidate:

```text
Am I ready for senior backend roles?
Find backend engineering jobs matching my skills.
Make me a 1 month roadmap for the missing skills.
Which jobs should I apply to first?
What projects should I build for the above roadmap?
```

Recruiter:

```text
Which jobs have the maximum applicants?
Show me the strongest applicants for my open jobs.
Give me applicant scores for all jobs applicants have applied to.
Which candidates are missing AWS or Kubernetes?
Generate interview kit for Full Stack AI Product Engineer at Zikra Infortech.
```

