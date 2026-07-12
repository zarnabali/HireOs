from __future__ import annotations

import re
from typing import Any
from uuid import uuid4

from langgraph.graph import END, StateGraph

from app.clients.openai_client import CachedOpenAIJsonClient
from app.deep_agents.context_offloading import compact_context
from app.deep_agents.events import event
from app.deep_agents.schemas import DeepAgentChatRequest, DeepAgentChatResponse
from app.deep_agents.state import DeepAgentState
from app.deep_agents.tools import DeepAgentTools
from app.services.ai_utils import extract_job_requirements, extract_keywords, flatten_text, get_any, unique_list


class HireOSDeepAgent:
    """LangGraph deep-agent harness for candidate and recruiter chat workflows."""

    GENERIC_FOCUS_TERMS = {
        "make",
        "month",
        "proper",
        "available",
        "roles",
        "jobs",
        "job",
        "become",
        "roadmap",
        "target",
        "hiring",
        "hireos",
        "recruiter",
        "candidate",
        "candidates",
        "applications",
        "application",
        "platform",
        "secure",
        "collaboration",
        "salary",
        "company",
        "companies",
        "role",
        "user",
        "users",
        "workflows",
        "workflow",
        "resume",
        "storage",
        "access",
        "ship",
        "complete",
        "capabilities",
        "capability",
        "posting",
        "posts",
        "demo",
        "learn",
        "skill",
        "skills",
        "above",
        "previous",
        "month",
        "months",
        "week",
        "weeks",
    }

    AI_ENGINEER_FOCUS = [
        "Python",
        "LangGraph",
        "LangChain",
        "OpenAI API",
        "RAG",
        "embeddings",
        "vector search",
        "FastAPI",
        "evaluation",
        "prompt engineering",
        "agent tools",
        "model observability",
    ]

    SENIOR_BACKEND_FOCUS = [
        "system design",
        "API architecture",
        "database design",
        "distributed systems",
        "observability",
        "testing strategy",
        "security",
        "performance optimization",
        "technical leadership",
    ]

    JOB_SEARCH_TERMS = {
        "job",
        "jobs",
        "role",
        "roles",
        "position",
        "positions",
        "available",
        "opening",
        "openings",
        "vacancy",
        "vacancies",
        "hiring",
    }

    CAREER_ADVICE_TERMS = {
        "salary",
        "income",
        "pay",
        "earn",
        "earning",
        "compensation",
        "career",
        "grow",
        "growth",
        "learn",
        "skill",
        "skills",
        "improve",
        "increase",
        "better",
        "next",
    }

    def __init__(self) -> None:
        self.tools = DeepAgentTools()
        self.graph = self._build_graph()

    def run(self, request: DeepAgentChatRequest) -> DeepAgentChatResponse:
        run_id = str(uuid4())
        final_state = self.graph.invoke(
            {
                "run_id": run_id,
                "thread_id": request.thread_id,
                "user_id": request.user_id,
                "role": request.role,
                "company_ids": request.company_ids,
                "message": request.message,
                "context": request.context,
                "candidate_context": request.candidate_context,
                "recruiter_context": request.recruiter_context,
                "memories": request.memories,
                "events": [],
                "warnings": [],
                "tool_results": {},
                "status": "pending",
            }
        )
        response = final_state.get("final_response") or {}
        return DeepAgentChatResponse.model_validate(
            {
                "success": final_state.get("status") != "failed",
                "runId": run_id,
                "threadId": request.thread_id,
                "role": request.role,
                "intent": final_state.get("intent") or "general",
                "answer": response.get("answer") or "I could not complete the agent workflow.",
                "renderType": response.get("renderType") or "markdown",
                "uiPayload": response.get("uiPayload") or {},
                "plan": final_state.get("plan") or [],
                "trace": final_state.get("events") or [],
                "contextSummary": final_state.get("context_summary") or "",
                "memoryUpdated": bool(response.get("memoryUpdated")),
                "confidence": response.get("confidence") or 0.72,
                "warnings": final_state.get("warnings") or [],
                "reviewRequired": bool(final_state.get("review_required")),
                "error": final_state.get("error"),
            }
        )

    def run_job_match_feature(self, payload: dict[str, Any]) -> dict[str, Any]:
        """Run the job matcher through the deep-agent tool harness while preserving the legacy response shape."""
        run_id = str(uuid4())
        structured_resume = get_any(payload, "structuredResume", "structured_resume", default={})
        jobs = list(get_any(payload, "jobs", default=[]))
        limit = int(get_any(payload, "limit", default=20) or 20)
        filters = get_any(payload, "filters", default={})
        plan = [
            self._plan_step("profile", "Profile Agent", "Use the extracted primary resume profile.", "read_structured_resume"),
            self._plan_step("jobs", "Job Agent", f"Review {len(jobs)} available jobs supplied by backend.", "read_available_jobs"),
            self._plan_step("match", "Matching Agent", "Rank jobs with skill, keyword, and profile evidence.", "match_jobs_to_candidate"),
            self._plan_step("final", "Answer Composer", "Return ranked matches with evidence for persistence and UI.", "compose_job_match_payload"),
        ]
        trace = [
            event(run_id=run_id, thread_id=None, event_type="node", node="planner", label="Planned job matching workflow", status="completed", summary=f"Prepared {len(plan)} deep-agent steps."),
            event(run_id=run_id, thread_id=None, event_type="tool", node="matching_agent", label="Ran job matcher tool", status="completed", summary=f"Scoring {len(jobs)} jobs against structured resume evidence.", metadata={"jobCount": len(jobs), "limit": limit}),
        ]
        result = self.tools.match_jobs(structured_resume, jobs, filters=filters, limit=limit)
        matches = result.get("matches") if isinstance(result.get("matches"), list) else []
        trace.append(event(run_id=run_id, thread_id=None, event_type="node", node="final_answer", label="Composed match response", status="completed", summary=f"Ranked {len(matches)} job matches."))
        return {
            **result,
            "agentRun": self._feature_agent_run(
                run_id=run_id,
                intent="candidate_job_match",
                render_type="job_matches",
                ui_payload=result,
                plan=plan,
                trace=trace,
                confidence=float(result.get("confidence") or 0.8),
                context_summary=f"Used structured resume evidence and {len(jobs)} backend-scoped open jobs.",
            ),
        }

    def run_interview_generation_feature(self, payload: dict[str, Any]) -> dict[str, Any]:
        """Run interview generation through the deep-agent tool harness while preserving the legacy response shape."""
        run_id = str(uuid4())
        structured_resume = get_any(payload, "structuredResume", "structured_resume", default={})
        job = get_any(payload, "job", default={})
        focus_areas = get_any(payload, "focusAreas", "focus_areas", default=[])
        difficulty = str(get_any(payload, "difficulty", default="medium") or "medium")
        question_count = int(get_any(payload, "questionCount", "question_count", default=8) or 8)
        plan = [
            self._plan_step("job", "Job Agent", "Read the target job description and requirements.", "read_job_description"),
            self._plan_step("candidate", "Candidate Evidence Agent", "Read resume skills, projects, and experience.", "read_candidate_resume"),
            self._plan_step("interview", "Interview Agent", "Generate role-specific questions, rubrics, and expected signals.", "generate_interview_kit"),
            self._plan_step("final", "Answer Composer", "Return a structured question kit for backend persistence.", "compose_interview_payload"),
        ]
        trace = [
            event(run_id=run_id, thread_id=None, event_type="node", node="planner", label="Planned interview generation workflow", status="completed", summary=f"Difficulty: {difficulty}."),
            event(run_id=run_id, thread_id=None, event_type="tool", node="interview_agent", label="Ran interview generator tool", status="completed", summary="Generating unique technical, behavioral, and system-design questions.", metadata={"focusAreas": focus_areas}),
        ]
        result = self.tools.generate_interview(
            structured_resume,
            job,
            focus_areas if isinstance(focus_areas, list) else [],
            difficulty=difficulty,
            question_count=question_count,
        )
        questions = get_any(result, "questions", "data", "questions", default=[])
        question_count = len(questions) if isinstance(questions, list) else 0
        trace.append(event(run_id=run_id, thread_id=None, event_type="node", node="final_answer", label="Composed interview kit", status="completed", summary=f"Generated {question_count} interview questions."))
        return {
            **result,
            "agentRun": self._feature_agent_run(
                run_id=run_id,
                intent="interview_generation",
                render_type="interview_kit",
                ui_payload=result,
                plan=plan,
                trace=trace,
                confidence=float(result.get("confidence") or 0.82),
                context_summary="Used recruiter/job context, candidate evidence, difficulty, and focus areas.",
            ),
        }

    def _build_graph(self):
        graph = StateGraph(DeepAgentState)
        graph.add_node("intake", self._intake_node)
        graph.add_node("load_memory", self._load_memory_node)
        graph.add_node("planner", self._planner_node)
        graph.add_node("candidate_context", self._candidate_context_node)
        graph.add_node("recruiter_context", self._recruiter_context_node)
        graph.add_node("job_context", self._job_context_node)
        graph.add_node("candidate_roadmap", self._candidate_roadmap_node)
        graph.add_node("candidate_job_match", self._candidate_job_match_node)
        graph.add_node("candidate_readiness", self._candidate_readiness_node)
        graph.add_node("recruiter_shortlist", self._recruiter_shortlist_node)
        graph.add_node("recruiter_interview", self._recruiter_interview_node)
        graph.add_node("final_answer", self._final_answer_node)
        graph.add_node("memory_write", self._memory_write_node)
        graph.add_node("error", self._error_node)

        graph.set_entry_point("intake")
        graph.add_edge("intake", "load_memory")
        graph.add_edge("load_memory", "planner")
        graph.add_conditional_edges(
            "planner",
            self._route_after_planner,
            {
                "candidate_context": "candidate_context",
                "recruiter_context": "recruiter_context",
                "error": "error",
            },
        )
        graph.add_edge("candidate_context", "job_context")
        graph.add_edge("recruiter_context", "job_context")
        graph.add_conditional_edges(
            "job_context",
            self._route_after_context,
            {
                "candidate_roadmap": "candidate_roadmap",
                "candidate_job_match": "candidate_job_match",
                "candidate_readiness": "candidate_readiness",
                "recruiter_shortlist": "recruiter_shortlist",
                "recruiter_interview": "recruiter_interview",
                "final_answer": "final_answer",
            },
        )
        graph.add_edge("candidate_roadmap", "final_answer")
        graph.add_edge("candidate_job_match", "final_answer")
        graph.add_edge("candidate_readiness", "final_answer")
        graph.add_edge("recruiter_shortlist", "final_answer")
        graph.add_edge("recruiter_interview", "final_answer")
        graph.add_edge("final_answer", "memory_write")
        graph.add_edge("memory_write", END)
        graph.add_edge("error", END)
        return graph.compile()

    def _intake_node(self, state: DeepAgentState) -> DeepAgentState:
        return self._with_event(
            {**state, "status": "running"},
            "intake",
            "Root agent received the task",
            "Parsed user message and initialized a deep-agent run.",
        )

    def _load_memory_node(self, state: DeepAgentState) -> DeepAgentState:
        supplied_memories = state.get("memories")
        if isinstance(supplied_memories, list) and supplied_memories:
            return self._with_event(
                state,
                "memory",
                "Loaded user memory",
                f"Loaded {len(supplied_memories)} recent agent memories from backend request context.",
                {"memoryCount": len(supplied_memories), "source": "request"},
            )
        try:
            memories = self.tools.load_memory(state["user_id"], state["role"])
        except Exception as exc:
            return self._with_event(
                {**state, "memories": [], "warnings": [*state.get("warnings", []), f"Memory unavailable: {str(exc)[:160]}"]},
                "memory",
                "Memory unavailable",
                "The agent continued without prior memory because backend memory context was unavailable.",
                {"error": str(exc)[:240]},
            )
        return self._with_event(
            {**state, "memories": memories},
            "memory",
            "Loaded user memory",
            f"Loaded {len(memories)} recent agent memories for continuity.",
            {"memoryCount": len(memories)},
        )

    def _planner_node(self, state: DeepAgentState) -> DeepAgentState:
        intent = self._detect_intent(state["message"], state["role"])
        goal = self._goal_from_message(state["message"], intent)
        task_instruction = self._root_task_instruction(state, intent, goal)
        plan = self._plan_for(intent, state["role"])
        refined = self._refine_plan_with_llm(state, intent, goal, plan)
        plan = refined or plan
        return self._with_event(
            {**state, "intent": intent, "goal": goal, "task_instruction": task_instruction, "plan": plan},
            "planner",
            "Planned the agent workflow",
            f"Intent: {intent}. Planned {len(plan)} steps. Target: {task_instruction.get('target', 'current request')}.",
            {"intent": intent, "goal": goal, "taskInstruction": task_instruction},
        )

    def _candidate_context_node(self, state: DeepAgentState) -> DeepAgentState:
        supplied_context = state.get("candidate_context")
        if isinstance(supplied_context, dict) and supplied_context:
            context = supplied_context
            if isinstance(state.get("context"), dict) and state["context"]:
                context = {**context, "requestContext": state["context"]}
            compacted, summary = compact_context(context)
            return self._with_event(
                {**state, "candidate_context": compacted, "context_summary": summary},
                "profile_agent",
                "Loaded candidate profile and resume context",
                summary,
                {"source": "request"},
            )
        try:
            context = self.tools.load_candidate_context(state["user_id"])
        except Exception as exc:
            fallback_context = state.get("context") or {}
            compacted, summary = compact_context(fallback_context)
            return self._with_event(
                {**state, "candidate_context": compacted, "context_summary": summary or "Candidate backend context unavailable.", "warnings": [*state.get("warnings", []), f"Candidate context unavailable: {str(exc)[:160]}"]},
                "profile_agent",
                "Candidate context unavailable",
                "The agent continued with request context only.",
                {"error": str(exc)[:240]},
            )
        if isinstance(state.get("context"), dict) and state["context"]:
            context = {**context, "requestContext": state["context"]}
        compacted, summary = compact_context(context)
        return self._with_event(
            {**state, "candidate_context": compacted, "context_summary": summary},
            "profile_agent",
            "Loaded candidate profile and resume context",
            summary,
        )

    def _recruiter_context_node(self, state: DeepAgentState) -> DeepAgentState:
        supplied_context = state.get("recruiter_context")
        if isinstance(supplied_context, dict) and supplied_context:
            context = supplied_context
            if isinstance(state.get("context"), dict) and state["context"]:
                context = {**context, "requestContext": state["context"]}
            compacted, summary = compact_context(context)
            return self._with_event(
                {**state, "recruiter_context": compacted, "context_summary": summary},
                "recruiter_context_agent",
                "Loaded recruiter workspace context",
                summary,
                {"source": "request"},
            )
        try:
            context = self.tools.load_recruiter_context(state["user_id"])
        except Exception as exc:
            fallback_context = state.get("context") or {}
            compacted, summary = compact_context(fallback_context)
            return self._with_event(
                {**state, "recruiter_context": compacted, "context_summary": summary or "Recruiter backend context unavailable.", "warnings": [*state.get("warnings", []), f"Recruiter context unavailable: {str(exc)[:160]}"]},
                "recruiter_context_agent",
                "Recruiter context unavailable",
                "The agent continued with request context only.",
                {"error": str(exc)[:240]},
            )
        if isinstance(state.get("context"), dict) and state["context"]:
            context = {**context, "requestContext": state["context"]}
        compacted, summary = compact_context(context)
        return self._with_event(
            {**state, "recruiter_context": compacted, "context_summary": summary},
            "recruiter_context_agent",
            "Loaded recruiter company and job context",
            summary,
        )

    def _job_context_node(self, state: DeepAgentState) -> DeepAgentState:
        job_id = self._job_id(state)
        if not job_id:
            return self._with_event(
                state,
                "job_agent",
                "No specific job selected",
                "The agent will use available jobs or general profile context.",
                {"jobId": None},
            )
        try:
            job = self.tools.load_job(job_id, user_id=state["user_id"], role=state["role"], company_ids=state.get("company_ids", []))
        except Exception as exc:
            return self._with_event(
                {**state, "warnings": [*state.get("warnings", []), f"Job context unavailable: {str(exc)[:160]}"]},
                "job_agent",
                "Job context unavailable",
                "The agent continued without a detailed job description.",
                {"jobId": job_id, "error": str(exc)[:240]},
            )
        return self._with_event(
            {**state, "job": job},
            "job_agent",
            "Loaded target job description",
            f"Loaded {job.get('title', 'target job')} and its requirements.",
            {"jobId": job_id, "title": job.get("title")},
        )

    def _candidate_roadmap_node(self, state: DeepAgentState) -> DeepAgentState:
        candidate_context = state.get("candidate_context") or {}
        resume = get_any(candidate_context, "primaryResume", default={})
        structured = get_any(resume, "structuredData", default={})
        job = state.get("job") or {}
        available_jobs = self._jobs_for_candidate(state, candidate_context)
        target_jobs = [job] if job else self._filter_jobs_for_message(available_jobs, state["message"]) or available_jobs
        match = self.tools.match_jobs(structured, target_jobs, limit=5)
        analysis = self.tools.analyze_resume(
            structured,
            target_role=str(job.get("title") or get_any(candidate_context, "profile", "desired_role", default="Target role")),
            target_job_description=str(job.get("description") or ""),
        )
        roadmap = self._build_roadmap(state, analysis, match)
        if self._wants_job_answer(state["message"].lower()):
            roadmap["eligibleJobsAfterRoadmap"] = self._eligible_jobs_after_roadmap(match, roadmap)
        return self._with_event(
            {**state, "tool_results": {**state.get("tool_results", {}), "resumeAnalysis": analysis, "jobMatch": match, "roadmap": roadmap}},
            "roadmap_agent",
            "Built candidate roadmap",
            "Compared profile against the job and created a week-by-week plan.",
            {"weeks": len(roadmap.get("weeks", []))},
        )

    def _candidate_job_match_node(self, state: DeepAgentState) -> DeepAgentState:
        candidate_context = state.get("candidate_context") or {}
        primary = get_any(candidate_context, "primaryResume", default={})
        structured = get_any(primary, "structuredData", default={}) if isinstance(primary, dict) else {}
        available_jobs = self._jobs_for_candidate(state, candidate_context)
        lower_message = state["message"].lower()
        wants_least_fit = self._asks_least_fit_jobs(lower_message)
        requested_count = self._requested_job_count(lower_message)
        if state.get("job"):
            jobs = [state["job"]]
        elif self._asks_all_available_jobs(lower_message):
            jobs = available_jobs
        elif self._asks_best_fit_across_available_jobs(lower_message) or wants_least_fit:
            jobs = available_jobs
        else:
            jobs = self._filter_jobs_for_message(available_jobs, state["message"]) or available_jobs
        match_limit = max(1, len(jobs)) if self._asks_all_available_jobs(lower_message) else min(max(1, requested_count), max(1, len(jobs)))
        match = self.tools.match_jobs(structured, jobs, limit=match_limit)
        if wants_least_fit:
            all_ranked = self.tools.match_jobs(structured, jobs, limit=max(1, len(jobs)))
            matches = sorted(all_ranked.get("matches", []), key=lambda item: int(item.get("matchScore") or 0))
            match = {
                **all_ranked,
                "matches": matches[:match_limit],
                "data": {**get_any(all_ranked, "data", default={}), "matches": matches[:match_limit]},
            }
        match_mode = "least_fit" if wants_least_fit else "all_jobs" if self._asks_all_available_jobs(lower_message) else "best_fit"
        match = {
            **match,
            "mode": match_mode,
            "requestedCount": match_limit,
            "totalJobsConsidered": len(jobs),
        }
        return self._with_event(
            {**state, "tool_results": {**state.get("tool_results", {}), "jobMatch": match}},
            "matching_agent",
            "Matched candidate to jobs",
            f"Ranked {len(match.get('matches', []))} jobs using resume evidence for {match_mode.replace('_', ' ')}.",
        )

    def _candidate_readiness_node(self, state: DeepAgentState) -> DeepAgentState:
        candidate_context = state.get("candidate_context") or {}
        primary = get_any(candidate_context, "primaryResume", default={})
        structured = get_any(primary, "structuredData", default={}) if isinstance(primary, dict) else {}
        available_jobs = self._jobs_for_candidate(state, candidate_context)
        target_jobs = self._filter_jobs_for_message(available_jobs, state["message"]) or available_jobs
        target_role = self._target_role_from_message(state["message"])
        analysis = self.tools.analyze_resume(
            structured,
            target_role=target_role,
            target_job_description=flatten_text(target_jobs[:5]),
        )
        match = self.tools.match_jobs(structured, target_jobs[:10], limit=5)
        readiness = self._build_readiness_payload(state, structured, analysis, match, target_jobs)
        return self._with_event(
            {**state, "tool_results": {**state.get("tool_results", {}), "resumeAnalysis": analysis, "jobMatch": match, "readiness": readiness}},
            "readiness_agent",
            "Assessed senior-role readiness",
            f"Readiness score: {readiness.get('score', 0)}/100 for {target_role}.",
            {"score": readiness.get("score"), "targetRole": target_role},
        )

    def _recruiter_shortlist_node(self, state: DeepAgentState) -> DeepAgentState:
        job_id = self._job_id(state) or self._most_active_recruiter_job_id(state)
        if not job_id:
            return {**state, "warnings": [*state.get("warnings", []), "Select a job before generating a recruiter shortlist."]}
        try:
            applicant_payload = self.tools.load_job_applicants(job_id, state["user_id"])
        except Exception as exc:
            return self._with_event(
                {**state, "warnings": [*state.get("warnings", []), f"Applicant context unavailable: {str(exc)[:160]}"]},
                "shortlist_agent",
                "Applicant context unavailable",
                "The agent could not load applicants for this job, so no shortlist was generated.",
                {"jobId": job_id, "error": str(exc)[:240]},
            )
        applicants = applicant_payload.get("applicants", [])
        job = applicant_payload.get("job", state.get("job", {}))
        scores = self.tools.score_candidates(job, applicants)
        shortlist = self._shortlist_payload(scores, applicants)
        return self._with_event(
            {**state, "job": job, "applicants": applicants, "tool_results": {**state.get("tool_results", {}), "candidateScores": scores, "shortlist": shortlist}},
            "shortlist_agent",
            "Ranked applicants for the job",
            f"Scored {len(shortlist.get('candidates', []))} applicants and prepared a shortlist.",
        )

    def _recruiter_interview_node(self, state: DeepAgentState) -> DeepAgentState:
        target = self._recruiter_interview_target(state)
        interview = self.tools.generate_interview(
            target["structuredResume"],
            target["job"],
            target["focusAreas"],
        )
        normalized = self._normalized_interview_kit(interview)
        return self._with_event(
            {
                **state,
                "job": target["job"],
                "tool_results": {
                    **state.get("tool_results", {}),
                    "interviewKit": normalized,
                    "interviewTarget": target,
                },
            },
            "interview_agent",
            "Generated interview questions",
            f"Prepared {len(normalized.get('questions', []))} interview questions for {target.get('candidateName', 'top candidate')} and {target.get('jobTitle', 'the selected role')}.",
        )

    def _final_answer_node(self, state: DeepAgentState) -> DeepAgentState:
        final = self._compose_final_response(state)
        return self._with_event(
            {**state, "final_response": final, "status": "success"},
            "final_answer",
            "Composed final response",
            f"Prepared a {final.get('renderType', 'markdown')} response for the frontend.",
        )

    def _memory_write_node(self, state: DeepAgentState) -> DeepAgentState:
        final = state.get("final_response", {})
        memory = {
            "intent": state.get("intent"),
            "goal": state.get("goal"),
            "summary": state.get("context_summary"),
            "renderType": final.get("renderType"),
            "answer": str(final.get("answer") or "")[:1000],
            "uiSummary": self._memory_ui_summary(final),
        }
        self.tools.save_run(
            run_id=state["run_id"],
            thread_id=state.get("thread_id"),
            user_id=state["user_id"],
            role=state["role"],
            goal=state.get("goal") or "",
            final_response=self._persisted_final_response(final),
            warnings=state.get("warnings", []),
            status=state.get("status", "success"),
        )
        self.tools.save_memory(user_id=state["user_id"], role=state["role"], run_id=state["run_id"], content=memory)
        return self._with_event(
            {**state, "final_response": {**final, "memoryUpdated": True}},
            "memory",
            "Saved agent memory",
            "Saved a compact summary for future conversations.",
        )

    def _persisted_final_response(self, final: dict[str, Any]) -> dict[str, Any]:
        """Persist only the user-facing answer metadata, not bulky evidence/tool payloads."""
        return {
            "answer": final.get("answer"),
            "renderType": final.get("renderType"),
            "confidence": final.get("confidence"),
        }

    def _memory_ui_summary(self, final: dict[str, Any]) -> dict[str, Any]:
        payload = final.get("uiPayload") if isinstance(final.get("uiPayload"), dict) else {}
        render_type = final.get("renderType")
        if render_type == "roadmap":
            weeks = payload.get("weeks") if isinstance(payload.get("weeks"), list) else []
            return {
                "title": payload.get("title"),
                "durationWeeks": payload.get("durationWeeks"),
                "focusAreas": [str(item) for item in payload.get("focusAreas", [])[:10] if str(item).strip()]
                if isinstance(payload.get("focusAreas"), list)
                else [],
                "weekThemes": [str(week.get("theme")) for week in weeks[:8] if isinstance(week, dict) and str(week.get("theme") or "").strip()],
            }
        if render_type == "job_matches":
            matches = payload.get("matches") if isinstance(payload.get("matches"), list) else []
            return {
                "matches": [
                    {
                        "title": match.get("title"),
                        "companyName": match.get("companyName"),
                        "missingSkills": match.get("missingSkills", [])[:8] if isinstance(match.get("missingSkills"), list) else [],
                        "matchedSkills": match.get("matchedSkills", [])[:8] if isinstance(match.get("matchedSkills"), list) else [],
                    }
                    for match in matches[:8]
                    if isinstance(match, dict)
                ]
            }
        if payload.get("gapAnalysis"):
            gap = payload.get("gapAnalysis") if isinstance(payload.get("gapAnalysis"), dict) else {}
            job = payload.get("job") if isinstance(payload.get("job"), dict) else {}
            return {
                "job": {
                    "title": job.get("title"),
                    "companyName": self._job_company_name(job) if job else None,
                },
                "gapSkills": [
                    str(skill)
                    for skill in [
                        *(gap.get("missingRequired", []) if isinstance(gap.get("missingRequired"), list) else []),
                        *(gap.get("missingNiceToHave", []) if isinstance(gap.get("missingNiceToHave"), list) else []),
                        *(gap.get("scoreToReach", []) if isinstance(gap.get("scoreToReach"), list) else []),
                    ]
                    if str(skill).strip()
                ][:12],
                "matchedSkills": gap.get("matched", [])[:8] if isinstance(gap.get("matched"), list) else [],
            }
        if payload.get("matches"):
            matches = payload.get("matches") if isinstance(payload.get("matches"), list) else []
            return {
                "queryTerms": payload.get("queryTerms", [])[:10] if isinstance(payload.get("queryTerms"), list) else [],
                "matches": [
                    {
                        "title": match.get("title"),
                        "companyName": match.get("companyName"),
                        "requiredSkills": match.get("requiredSkills", [])[:8] if isinstance(match.get("requiredSkills"), list) else [],
                    }
                    for match in matches[:8]
                    if isinstance(match, dict)
                ],
            }
        if payload.get("recommendedSkills"):
            return {
                "recommendedSkills": payload.get("recommendedSkills", [])[:12]
                if isinstance(payload.get("recommendedSkills"), list)
                else [],
                "targetJobs": payload.get("targetJobs", [])[:6] if isinstance(payload.get("targetJobs"), list) else [],
            }
        return {}

    def _error_node(self, state: DeepAgentState) -> DeepAgentState:
        return {
            **state,
            "status": "failed",
            "error": {"code": "DEEP_AGENT_ROUTING_ERROR", "message": "The deep agent could not route this request."},
        }

    def _route_after_planner(self, state: DeepAgentState) -> str:
        if state.get("role") == "candidate":
            return "candidate_context"
        if state.get("role") in {"recruiter", "admin"}:
            return "recruiter_context"
        return "error"

    def _route_after_context(self, state: DeepAgentState) -> str:
        intent = state.get("intent")
        if intent == "candidate_roadmap":
            return "candidate_roadmap"
        if intent == "candidate_job_match":
            return "candidate_job_match"
        if intent == "candidate_readiness":
            return "candidate_readiness"
        if intent == "recruiter_shortlist":
            return "recruiter_shortlist"
        if intent == "recruiter_interview":
            return "recruiter_interview"
        return "final_answer"

    def _with_event(
        self,
        state: DeepAgentState,
        node: str,
        label: str,
        summary: str,
        metadata: dict[str, Any] | None = None,
    ) -> DeepAgentState:
        evt = event(
            run_id=state["run_id"],
            thread_id=state.get("thread_id"),
            event_type="node",
            node=node,
            label=label,
            status="completed",
            summary=summary,
            metadata=metadata,
        )
        try:
            self.tools.save_event(evt, user_id=state["user_id"], role=state["role"])
        except Exception:
            pass
        return {**state, "events": [*state.get("events", []), evt]}

    def _detect_intent(self, message: str, role: str) -> str:
        lower = message.lower()
        if role == "candidate":
            wants_roadmap = self._wants_roadmap(lower)
            wants_job_answer = self._wants_job_answer(lower)
            is_roadmap_creation = any(term in lower for term in ["make", "create", "build", "give me", "prepare"]) and wants_roadmap
            if self._wants_cover_letter(lower):
                return "candidate_cover_letter"
            if self._wants_project_ideas(lower):
                return "candidate_project_ideas"
            if self._wants_job_gap(lower):
                return "candidate_job_gap"
            if self._wants_job_detail(lower):
                return "candidate_job_detail"
            if is_roadmap_creation:
                return "candidate_roadmap"
            if self._asks_career_advice(lower):
                return "candidate_career_advice"
            if self._asks_category_job_search(lower):
                return "candidate_job_search"
            if wants_job_answer and not is_roadmap_creation:
                return "candidate_job_match"
            if wants_roadmap:
                return "candidate_roadmap"
            if wants_job_answer:
                return "candidate_job_match"
            if self._asks_job_search(lower):
                return "candidate_job_search"
            if any(term in lower for term in ["am i ready", "ready for", "senior", "qualified", "fit for", "can i apply"]):
                return "candidate_readiness"
            return "candidate_general"
        if any(term in lower for term in ["interview", "interveiw", "inteview", "interviev", "question", "questions", "screening", "interview kit", "inteview kit"]):
            return "recruiter_interview"
        if any(term in lower for term in ["shortlist", "best applicant", "best candidate", "rank", "top applicants"]):
            return "recruiter_shortlist"
        return "recruiter_general"

    def _wants_roadmap(self, lower_message: str) -> bool:
        return any(
            term in lower_message
            for term in [
                "roadmap",
                "1 month",
                "one month",
                "2 month",
                "two month",
                "1 week",
                "one week",
                "2 week",
                "two week",
                "learning plan",
                "study plan",
                "prep plan",
                "preparation plan",
                "prepare for this job",
            ]
        )

    def _wants_job_answer(self, lower_message: str) -> bool:
        return any(
            term in lower_message
            for term in [
                "match",
                "find jobs",
                "best jobs",
                "which job",
                "which jobs",
                "what jobs",
                "which role",
                "which backend role",
                "from that list",
                "that list",
                "available jobs",
                "should apply",
                "apply for",
                "apply to first",
                "best fit",
                "good fit",
                "fit for me",
                "suitable",
                "best suitable",
                "eligible for",
                "eligibl",
                "jobs will i",
                "roles will i",
                "can i apply",
                "after doing",
                "after this roadmap",
                "after the roadmap",
                "after above roadmap",
            ]
        )

    def _wants_cover_letter(self, lower_message: str) -> bool:
        return "cover letter" in lower_message or "coverletter" in lower_message or "application letter" in lower_message

    def _wants_job_detail(self, lower_message: str) -> bool:
        asks_detail = any(
            term in lower_message
            for term in [
                "job description",
                "job desc",
                "jd",
                "job detail",
                "job details",
                "description for",
                "description of",
                "details for",
                "details of",
                "requirements for",
                "requirements of",
            ]
        )
        mentions_job = any(term in lower_message for term in ["job", "role", "position", "jd"])
        return asks_detail and mentions_job

    def _wants_job_gap(self, lower_message: str) -> bool:
        asks_gap = any(
            term in lower_message
            for term in [
                "missing skill",
                "missing skills",
                "skills are missing",
                "skill gap",
                "skills gap",
                "what skill",
                "what skills",
                "which skill",
                "which skills",
                "need to learn",
                "need to get",
                "skills i need",
                "skill i need",
                "learn to get",
                "100% score",
                "100 score",
                "hundred percent",
            ]
        )
        mentions_job = any(term in lower_message for term in ["job", "role", "position", "score", "match"])
        return asks_gap and mentions_job

    def _asks_job_search(self, lower_message: str) -> bool:
        has_job_term = any(term in lower_message for term in self.JOB_SEARCH_TERMS)
        asks_presence = any(term in lower_message for term in ["are there", "any", "available", "show", "list", "find", "search", "do you have"])
        return has_job_term and asks_presence

    def _asks_category_job_search(self, lower_message: str) -> bool:
        if self._asks_all_available_jobs(lower_message) or self._asks_best_fit_across_available_jobs(lower_message):
            return False
        if any(term in lower_message for term in ["match", "best fit", "suitable", "should apply", "eligible"]):
            return False
        category_terms = {
            "sales",
            "marketing",
            "hr",
            "human resources",
            "talent",
            "recruiting",
            "recruiter",
            "customer success",
            "support",
            "finance",
            "operations",
            "design",
        }
        return self._asks_job_search(lower_message) and any(term in lower_message for term in category_terms)

    def _asks_career_advice(self, lower_message: str) -> bool:
        if any(term in lower_message for term in ["what is", "define", "explain"]):
            return False
        return any(term in lower_message for term in self.CAREER_ADVICE_TERMS)

    def _asks_all_available_jobs(self, lower_message: str) -> bool:
        asks_available_jobs = "available jobs" in lower_message or "all jobs" in lower_message
        asks_all = any(term in lower_message for term in ["show me all", "all the jobs", "all jobs", "list all", "every job", "all available"])
        return asks_available_jobs and asks_all

    def _asks_best_fit_across_available_jobs(self, lower_message: str) -> bool:
        asks_best_fit = any(
            term in lower_message
            for term in [
                "best fit",
                "bestfit",
                "best suitable",
                "suitable for",
                "should apply",
                "which job am i",
                "which jobs am i",
                "jobs am i the best",
            ]
        )
        has_specific_role_family = any(term in lower_message for term in ["backend", "frontend", "mobile", "cloud", "devops", "ai role", "ai roles", "ai engineer", "machine learning"])
        return asks_best_fit and not has_specific_role_family

    def _asks_least_fit_jobs(self, lower_message: str) -> bool:
        return any(
            term in lower_message
            for term in [
                "least fit",
                "least suitable",
                "worst fit",
                "lowest fit",
                "lowest match",
                "poor fit",
                "bad fit",
                "not fit",
                "not suitable",
            ]
        )

    def _requested_job_count(self, lower_message: str, default: int = 10) -> int:
        number_words = {
            "one": 1,
            "two": 2,
            "three": 3,
            "four": 4,
            "five": 5,
            "six": 6,
            "seven": 7,
            "eight": 8,
            "nine": 9,
            "ten": 10,
        }
        patterns = [
            r"\btop\s+(\d{1,2})\b",
            r"\bfirst\s+(\d{1,2})\b",
            r"\bbest\s+(\d{1,2})\b",
            r"\bleast\s+(\d{1,2})\b",
            r"\bworst\s+(\d{1,2})\b",
            r"\bgive\s+me\s+(\d{1,2})\b",
            r"\bshow\s+me\s+(\d{1,2})\b",
            r"\b(\d{1,2})\s+(?:top|best|least|worst|jobs|roles)\b",
        ]
        for pattern in patterns:
            match = re.search(pattern, lower_message)
            if match:
                return max(1, min(50, int(match.group(1))))
        for word, count in number_words.items():
            if re.search(rf"\b(?:top|first|best|least|worst|give me|show me)\s+{word}\b", lower_message):
                return count
        return default

    def _wants_project_ideas(self, lower_message: str) -> bool:
        asks_project = any(term in lower_message for term in ["project", "projects", "demo", "portfolio"])
        asks_recommendation = any(term in lower_message for term in ["recommend", "idea", "ideas", "what should", "give me demo", "demo project", "sample"])
        references_prior_plan = any(term in lower_message for term in ["above roadmap", "that roadmap", "this roadmap", "roadmap", "above skills", "these skills", "those skills", "learn"])
        topic_specific = bool(self._focus_from_current_prompt(lower_message))
        short_project_prompt = len(lower_message.split()) <= 4 and asks_project
        return asks_project and asks_recommendation and (references_prior_plan or topic_specific or short_project_prompt)

    def _goal_from_message(self, message: str, intent: str) -> str:
        return f"{intent}: {message[:300]}"

    def _plan_for(self, intent: str, role: str) -> list[dict[str, Any]]:
        if intent == "candidate_roadmap":
            steps = [
                ("profile", "Profile Agent", "Load candidate profile and primary resume"),
                ("job", "Job Agent", "Load target job and JD"),
                ("match", "Matching Agent", "Compare candidate profile against job requirements"),
                ("roadmap", "Roadmap Agent", "Create a two-month plan"),
            ]
        elif intent == "candidate_job_match":
            steps = [
                ("profile", "Profile Agent", "Load candidate profile and resume"),
                ("jobs", "Job Agent", "Load available jobs"),
                ("match", "Matching Agent", "Rank jobs with evidence"),
            ]
        elif intent == "candidate_job_detail":
            steps = [
                ("profile", "Profile Agent", "Load candidate profile for scoped access"),
                ("jobs", "Job Agent", "Find the requested available job"),
                ("answer", "Answer Agent", "Return job description, requirements, and company details"),
            ]
        elif intent == "candidate_job_gap":
            steps = [
                ("profile", "Profile Agent", "Load candidate primary resume skills"),
                ("jobs", "Job Agent", "Find the requested available job"),
                ("gap", "Gap Agent", "Compare resume skills with job requirements"),
                ("answer", "Career Coach Agent", "Return missing skills and a focused learning plan"),
            ]
        elif intent == "candidate_job_search":
            steps = [
                ("profile", "Profile Agent", "Load candidate profile for scoped access"),
                ("jobs", "Job Agent", "Search available jobs by the user's requested category"),
                ("answer", "Root Agent", "Summarize matching roles with company names and next actions"),
            ]
        elif intent == "candidate_career_advice":
            steps = [
                ("profile", "Profile Agent", "Load candidate resume, skills, and career context"),
                ("jobs", "Job Agent", "Inspect available jobs, salaries, and repeated requirements"),
                ("synthesis", "Root Agent", "Recommend the highest-impact skills and next moves"),
            ]
        elif intent == "candidate_readiness":
            steps = [
                ("profile", "Profile Agent", "Load candidate resume, skills, projects, and experience"),
                ("jobs", "Job Agent", "Find relevant senior/backend jobs from available roles"),
                ("analysis", "Readiness Agent", "Compare evidence against senior-role expectations"),
                ("advice", "Career Coach Agent", "Return a clear readiness verdict and gap plan"),
            ]
        elif intent == "candidate_project_ideas":
            steps = [
                ("memory", "Memory Agent", "Read the prior roadmap and conversation goal"),
                ("profile", "Profile Agent", "Load candidate skills and project evidence"),
                ("jobs", "Job Agent", "Inspect available AI jobs for portfolio signals"),
                ("projects", "Project Coach Agent", "Recommend concrete demo projects with deliverables"),
            ]
        elif intent == "candidate_cover_letter":
            steps = [
                ("profile", "Profile Agent", "Load candidate resume, skills, and project evidence"),
                ("memory", "Memory Agent", "Use the latest matched jobs when the user refers to above jobs"),
                ("jobs", "Job Agent", "Select a target job from available jobs or recent job matches"),
                ("letter", "Writing Agent", "Compose a tailored cover letter grounded in resume and job evidence"),
            ]
        elif intent == "recruiter_shortlist":
            steps = [
                ("job", "Job Agent", "Load job requirements"),
                ("applicants", "Applicant Agent", "Load authorized applicants"),
                ("score", "Candidate Scoring Agent", "Score applicants against the JD"),
                ("shortlist", "Shortlist Agent", "Prepare ranked recommendation"),
                ("interview", "Interview Agent", "Generate interview focus"),
            ]
        elif intent == "recruiter_interview":
            steps = [
                ("job", "Job Agent", "Load job context"),
                ("applicants", "Applicant Agent", "Load applicants if a job is selected"),
                ("interview", "Interview Agent", "Generate role-specific interview kit"),
            ]
        else:
            steps = [("context", "Context Agent", f"Load scoped {role} context"), ("answer", "Root Agent", "Answer using available context")]
        return [
            {"id": step_id, "title": title, "agent": title, "tool": None, "status": "pending", "summary": summary}
            for step_id, title, summary in steps
        ]

    def _plan_step(self, step_id: str, title: str, summary: str, tool: str) -> dict[str, Any]:
        return {"id": step_id, "title": title, "agent": title, "tool": tool, "status": "completed", "summary": summary}

    def _feature_agent_run(
        self,
        *,
        run_id: str,
        intent: str,
        render_type: str,
        ui_payload: dict[str, Any],
        plan: list[dict[str, Any]],
        trace: list[dict[str, Any]],
        confidence: float,
        context_summary: str,
    ) -> dict[str, Any]:
        return {
            "success": True,
            "runId": run_id,
            "threadId": None,
            "role": "candidate" if intent == "candidate_job_match" else "recruiter",
            "intent": intent,
            "answer": "Deep-agent feature workflow completed.",
            "renderType": render_type,
            "uiPayload": ui_payload,
            "plan": plan,
            "trace": trace,
            "contextSummary": context_summary,
            "memoryUpdated": False,
            "confidence": confidence,
            "warnings": [],
            "reviewRequired": False,
            "error": None,
        }

    def _refine_plan_with_llm(self, state: DeepAgentState, intent: str, goal: str, plan: list[dict[str, Any]]) -> list[dict[str, Any]] | None:
        llm = CachedOpenAIJsonClient().complete_json(
            system_prompt=(
                "You are a planning node for HireOS. Return compact JSON with key plan only. "
                "Plan must be an array of steps with id,title,agent,summary. Do not include hidden reasoning."
            ),
            payload=str({"role": state["role"], "intent": intent, "goal": goal, "defaultPlan": plan}),
            fallback={},
        )
        maybe_plan = llm.get("plan")
        if not isinstance(maybe_plan, list):
            return None
        refined = []
        for idx, item in enumerate(maybe_plan[:8]):
            if not isinstance(item, dict):
                continue
            refined.append(
                {
                    "id": str(item.get("id") or f"step_{idx + 1}"),
                    "title": str(item.get("title") or "Agent step"),
                    "agent": str(item.get("agent") or "Root Agent"),
                    "tool": item.get("tool"),
                    "status": "pending",
                    "summary": str(item.get("summary") or ""),
                }
            )
        return refined or None

    def _request_context(self, state: DeepAgentState) -> dict[str, Any]:
        context = state.get("context")
        return context if isinstance(context, dict) else {}

    def _local_context_memories(self, state: DeepAgentState) -> list[dict[str, Any]]:
        """Convert frontend-visible chat state into memory-shaped context.

        Backend memory remains the durable source, but the current browser tab can
        hold the freshest structured roadmap/job result before the next memory
        write is visible. This keeps follow-ups like "above roadmap" grounded in
        what the user just saw without storing bulky trace data.
        """
        context = self._request_context(state)
        memories: list[dict[str, Any]] = []
        latest = context.get("lastStructuredAgentRun")
        if isinstance(latest, dict):
            memories.append({"createdAt": "9999-local-latest", "content": {"uiSummary": latest, "answer": latest.get("answer")}})
        recent_messages = context.get("recentMessages")
        if isinstance(recent_messages, list):
            for index, message in enumerate(reversed(recent_messages[-8:])):
                if not isinstance(message, dict):
                    continue
                agent_summary = message.get("agentSummary")
                content = str(message.get("content") or "").strip()
                if isinstance(agent_summary, dict):
                    memories.append(
                        {
                            "createdAt": f"9999-local-message-{index:02d}",
                            "content": {"uiSummary": agent_summary, "answer": agent_summary.get("answer") or content},
                        }
                    )
                elif content:
                    memories.append(
                        {
                            "createdAt": f"9999-local-message-{index:02d}",
                            "content": {"answer": content},
                        }
                    )
        return memories

    def _memory_context_items(self, state: DeepAgentState, limit: int = 6) -> list[dict[str, Any]]:
        backend_memories = state.get("memories", [])
        durable = self._recent_memories_newest_first(backend_memories, limit=limit) if isinstance(backend_memories, list) else []
        return [*self._local_context_memories(state), *durable][:limit]

    def _root_task_instruction(self, state: DeepAgentState, intent: str, goal: str) -> dict[str, Any]:
        """Root-agent interpretation of the current request.

        This is intentionally generic: it extracts what the user is asking for,
        what context should be used, and what must be produced. Subagents/tools
        provide context; the root agent remains responsible for the answer shape.
        """
        message = state["message"]
        references_prior = self._references_prior_context(message)
        duration_weeks = self._roadmap_duration_weeks(message) if self._wants_roadmap(message.lower()) else None
        prompt_focus = self._focus_from_current_prompt(message)
        prior_focus = self._roadmap_focus_from_recent_memory(state) if references_prior else []
        fallback_focus = self._clean_focus_terms([*prompt_focus, *prior_focus], message)[:12]
        fallback = {
            "deliverable": intent,
            "target": ", ".join(fallback_focus[:4]) or message[:120],
            "focusAreas": fallback_focus,
            "durationWeeks": duration_weeks,
            "usePriorContext": references_prior,
            "needsProfile": state.get("role") == "candidate",
            "needsJobs": any(term in message.lower() for term in ["job", "jobs", "role", "roles", "apply", "salary", "available"]),
            "needsMemory": references_prior,
            "answerRequirements": [
                "Answer the current user prompt directly.",
                "Use prior memory only when the prompt references previous context.",
                "Do not replace the user's requested topic with stale job or roadmap context.",
            ],
        }
        result = CachedOpenAIJsonClient().complete_json(
            system_prompt=(
                "You are the HireOS root agent planner. Convert the user's current message into a compact task instruction. "
                "Do not solve the task and do not expose hidden reasoning. Current prompt wins over memory. "
                "Return JSON only with keys: deliverable, target, focusAreas, durationWeeks, usePriorContext, needsProfile, needsJobs, needsMemory, answerRequirements. "
                "focusAreas must be concrete topics/skills from the prompt or referenced recent memory, not generic words. "
                "If the prompt says above/previous/that/these, resolve the reference from recent memory. Otherwise ignore stale memory."
            ),
            payload=str(
                {
                    "userPrompt": message,
                    "role": state.get("role"),
                    "intent": intent,
                    "goal": goal,
                    "recentMemory": self._memory_context_items(state, limit=5),
                    "fallbackInstruction": fallback,
                }
            ),
            fallback=fallback,
            temperature=0.1,
        )
        if not isinstance(result, dict):
            return fallback
        focus = result.get("focusAreas")
        normalized_focus = self._clean_focus_terms([str(item) for item in focus if str(item).strip()], message)[:12] if isinstance(focus, list) else fallback_focus
        duration = result.get("durationWeeks")
        try:
            normalized_duration = int(duration) if duration is not None else duration_weeks
        except (TypeError, ValueError):
            normalized_duration = duration_weeks
        requirements = result.get("answerRequirements")
        return {
            "deliverable": str(result.get("deliverable") or fallback["deliverable"]),
            "target": str(result.get("target") or fallback["target"]),
            "focusAreas": normalized_focus,
            "durationWeeks": normalized_duration,
            "usePriorContext": bool(result.get("usePriorContext")) if "usePriorContext" in result else references_prior,
            "needsProfile": bool(result.get("needsProfile")) if "needsProfile" in result else fallback["needsProfile"],
            "needsJobs": bool(result.get("needsJobs")) if "needsJobs" in result else fallback["needsJobs"],
            "needsMemory": bool(result.get("needsMemory")) if "needsMemory" in result else fallback["needsMemory"],
            "answerRequirements": [str(item) for item in requirements[:8] if str(item).strip()] if isinstance(requirements, list) else fallback["answerRequirements"],
        }

    def _job_id(self, state: DeepAgentState) -> str | None:
        context = state.get("context") or {}
        for key in ["jobId", "job_id", "selectedJobId"]:
            value = context.get(key)
            if isinstance(value, str) and value:
                return value
        return None

    def _build_roadmap(self, state: DeepAgentState, analysis: dict[str, Any], match: dict[str, Any]) -> dict[str, Any]:
        task_instruction = state.get("task_instruction") if isinstance(state.get("task_instruction"), dict) else {}
        requested_duration = task_instruction.get("durationWeeks")
        try:
            duration_weeks = max(1, min(24, int(requested_duration))) if requested_duration else self._roadmap_duration_weeks(state["message"])
        except (TypeError, ValueError):
            duration_weeks = self._roadmap_duration_weeks(state["message"])
        missing = get_any(match, "matches", default=[])
        first = missing[0] if isinstance(missing, list) and missing else {}
        missing_skills = first.get("missingSkills") if isinstance(first, dict) else []
        if not isinstance(missing_skills, list):
            missing_skills = []
        data = analysis.get("data") if isinstance(analysis.get("data"), dict) else {}
        missing_keywords = data.get("missingKeywords") if isinstance(data, dict) else []
        if not isinstance(missing_keywords, list):
            missing_keywords = []
        instruction_focus = task_instruction.get("focusAreas") if isinstance(task_instruction.get("focusAreas"), list) else []
        target_focus = self._focus_from_task_instruction(task_instruction, state["message"])
        preferred = self._clean_focus_terms([*target_focus, *[str(item) for item in instruction_focus]], state["message"])
        references_prior = bool(task_instruction.get("usePriorContext")) if "usePriorContext" in task_instruction else self._references_prior_context(state["message"])
        prior_focus = self._roadmap_focus_from_recent_memory(state) if references_prior and not preferred else []
        context_focus = self._roadmap_focus_from_context(state)
        if prior_focus and not preferred:
            context_focus = []
        fallback_focus = self._clean_focus_terms(
            [*preferred, *prior_focus, *[str(skill) for skill in missing_skills], *[str(item) for item in missing_keywords], *context_focus],
            state["message"],
        )[: max(4, min(duration_weeks, 8))]
        instruction = self._roadmap_instruction(
            state,
            duration_weeks=duration_weeks,
            fallback_focus=fallback_focus,
            match=match,
            analysis=analysis,
        )
        raw_instruction_focus = [str(item) for item in instruction.get("focusAreas", [])]
        if target_focus:
            root_terms = {term.lower() for term in target_focus}
            root_aligned = [
                item
                for item in raw_instruction_focus
                if item.lower() in root_terms or any(term in item.lower() or item.lower() in term for term in root_terms)
            ]
            raw_instruction_focus = [*target_focus, *root_aligned]
        focus = self._clean_focus_terms(raw_instruction_focus, state["message"])[: max(4, min(duration_weeks, 8))]
        if not focus:
            focus = fallback_focus or ["job-specific projects", "system design", "interview practice"]
        weeks = []
        instruction_weeks = instruction.get("weeks") if isinstance(instruction.get("weeks"), list) else []
        for index in range(duration_weeks):
            skill = focus[index % len(focus)]
            llm_week = instruction_weeks[index] if index < len(instruction_weeks) and isinstance(instruction_weeks[index], dict) else {}
            weeks.append(
                {
                    "week": index + 1,
                    "theme": str(llm_week.get("theme") or skill.title()),
                    "actions": self._normalized_actions(llm_week.get("actions"), self._roadmap_actions(skill, state["message"], instruction)),
                    "project": self._normalized_project(llm_week.get("project"), self._roadmap_project(skill, index + 1, state["message"], instruction)),
                    "proof": str(llm_week.get("proof") or "Committed project work, updated resume bullet, and interview notes."),
                }
            )
        return {
            "title": str(instruction.get("title") or f"{self._roadmap_duration_label(duration_weeks).title()} job readiness roadmap"),
            "durationWeeks": duration_weeks,
            "durationLabel": self._roadmap_duration_label(duration_weeks),
            "focusAreas": focus,
            "weeks": weeks,
        }

    def _jobs_for_candidate(self, state: DeepAgentState, candidate_context: dict[str, Any]) -> list[dict[str, Any]]:
        jobs = get_any(candidate_context, "availableJobs", "jobs", default=[])
        if isinstance(jobs, list) and jobs:
            return [job for job in jobs if isinstance(job, dict)]
        request_context = state.get("context") if isinstance(state.get("context"), dict) else {}
        visible_jobs = get_any(request_context, "availableJobs", "jobs", "visibleJobs", default=[])
        if isinstance(visible_jobs, list):
            return [job for job in visible_jobs if isinstance(job, dict)]
        return []

    def _filter_jobs_for_message(self, jobs: list[dict[str, Any]], message: str) -> list[dict[str, Any]]:
        role_filtered = self._filter_jobs_by_requested_role_family(jobs, message)
        search_jobs = role_filtered or jobs
        message_keywords = set(extract_keywords(message))
        if not message_keywords:
            return search_jobs[:10]
        scored: list[tuple[int, dict[str, Any]]] = []
        for job in search_jobs:
            haystack = set(extract_keywords(flatten_text(job)))
            score = len(message_keywords & haystack)
            title = str(job.get("title") or "").lower()
            if "ai" in message.lower() and ("ai" in title or "machine learning" in title or "ml" in title):
                score += 4
            if "backend" in message.lower() and ("backend" in title or self._job_has_any(job, self.BACKEND_JOB_TERMS)):
                score += 5
            if score:
                scored.append((score, job))
        scored.sort(key=lambda item: item[0], reverse=True)
        return [job for _, job in scored[:10]]

    BACKEND_JOB_TERMS = {
        "backend",
        "back-end",
        "server",
        "api",
        "apis",
        "rest",
        "graphql",
        "node",
        "node.js",
        "express",
        "fastapi",
        "django",
        "flask",
        "postgres",
        "postgresql",
        "mysql",
        "redis",
        "microservice",
        "microservices",
    }

    BACKEND_TITLE_TERMS = {
        "backend",
        "back-end",
        "api engineer",
        "server engineer",
        "node.js engineer",
        "node engineer",
        "fastapi engineer",
        "python fastapi engineer",
    }

    AI_JOB_TERMS = {
        "ai",
        "artificial intelligence",
        "machine learning",
        "ml",
        "llm",
        "rag",
        "langchain",
        "langgraph",
        "openai",
        "embedding",
        "embeddings",
        "vector",
        "model",
        "prompt",
        "agent",
    }

    MOBILE_JOB_TERMS = {"mobile", "react native", "flutter", "android", "ios", "swift", "kotlin"}
    CLOUD_JOB_TERMS = {"cloud", "devops", "platform", "aws", "azure", "gcp", "kubernetes", "terraform", "sre"}

    def _filter_jobs_by_requested_role_family(self, jobs: list[dict[str, Any]], message: str) -> list[dict[str, Any]]:
        lower = message.lower()
        role_terms: set[str] = set()
        if "backend" in lower or "back-end" in lower:
            title_matches = [job for job in jobs if self._job_title_has_any(job, self.BACKEND_TITLE_TERMS)]
            if title_matches:
                return title_matches
            role_terms = self.BACKEND_JOB_TERMS
        elif any(term in lower for term in ["ai role", "ai roles", "ai engineer", "ai jobs", "ml role", "machine learning"]):
            role_terms = self.AI_JOB_TERMS
        elif any(term in lower for term in ["mobile", "react native", "flutter", "android", "ios"]):
            role_terms = self.MOBILE_JOB_TERMS
        elif any(term in lower for term in ["cloud", "devops", "platform", "sre"]):
            role_terms = self.CLOUD_JOB_TERMS
        if not role_terms:
            return []
        return [job for job in jobs if self._job_has_any(job, role_terms)]

    def _job_title_has_any(self, job: dict[str, Any], terms: set[str]) -> bool:
        title = str(job.get("title") or "").lower()
        return any(term in title for term in terms)

    def _job_has_any(self, job: dict[str, Any], terms: set[str]) -> bool:
        haystack = flatten_text(
            {
                "title": job.get("title"),
                "description": job.get("description"),
                "requirements": extract_job_requirements(job),
                "skills": get_any(job, "required_skills", "requiredSkills", "skills", default=[]),
            }
        ).lower()
        return any(term in haystack for term in terms)

    def _roadmap_focus_from_context(self, state: DeepAgentState) -> list[str]:
        candidate_context = state.get("candidate_context") or {}
        jobs = self._filter_jobs_for_message(self._jobs_for_candidate(state, candidate_context), state["message"])
        requirements: list[str] = []
        for job in jobs[:8]:
            requirements.extend(extract_job_requirements(job))
        message_focus = extract_keywords(state["message"])
        focus = unique_list([*message_focus, *requirements])
        return self._clean_focus_terms(focus, state["message"])[:6]

    def _focus_from_task_instruction(self, task_instruction: dict[str, Any], message: str) -> list[str]:
        focus: list[str] = []
        target = str(task_instruction.get("target") or "")
        if target:
            focus.extend(extract_keywords(target))
            return self._clean_focus_terms(focus, message)[:8]
        values = task_instruction.get("focusAreas")
        if isinstance(values, list):
            focus.extend(str(item) for item in values if str(item).strip())
        return self._clean_focus_terms(focus, message)[:8]

    def _clean_focus_terms(self, values: list[str], message: str) -> list[str]:
        lowered_message = message.lower()
        preferred = self._preferred_focus_for_message(message)

        cleaned: list[str] = []
        for value in [*preferred, *values]:
            item = str(value).strip()
            key = item.lower()
            if not item or key in self.GENERIC_FOCUS_TERMS:
                continue
            if len(item) < 3 and key not in {"ai", "ml"}:
                continue
            if key not in {existing.lower() for existing in cleaned}:
                cleaned.append(item)
        return cleaned

    def _roadmap_instruction(
        self,
        state: DeepAgentState,
        *,
        duration_weeks: int,
        fallback_focus: list[str],
        match: dict[str, Any],
        analysis: dict[str, Any],
    ) -> dict[str, Any]:
        fallback = self._fallback_roadmap_instruction(state, duration_weeks, fallback_focus)
        candidate_context = state.get("candidate_context") or {}
        jobs = self._jobs_for_candidate(state, candidate_context)
        payload = {
            "userPrompt": state["message"],
            "rootTaskInstruction": state.get("task_instruction", {}),
            "durationWeeks": duration_weeks,
            "candidateProfile": {
                "skills": self._candidate_skill_list(state)[:20],
                "desiredRole": get_any(candidate_context, "profile", "desired_role", default=None),
            },
            "availableJobs": [
                {
                    "title": job.get("title"),
                    "company": self._job_company_name(job),
                    "requiredSkills": self._explicit_job_requirements(job)[:8],
                    "description": str(job.get("description") or "")[:600],
                }
                for job in jobs[:12]
            ],
            "matchOutput": {
                "matches": get_any(match, "matches", default=[])[:5] if isinstance(get_any(match, "matches", default=[]), list) else [],
            },
            "resumeAnalysis": analysis.get("data") if isinstance(analysis.get("data"), dict) else {},
            "recentMemory": self._memory_context_items(state, limit=5),
            "fallbackFocus": fallback_focus,
        }
        result = CachedOpenAIJsonClient().complete_json(
            system_prompt=(
                "You are the HireOS root agent. Interpret the user's current prompt and rootTaskInstruction first. "
                "Use profile, jobs, tool outputs, and memory only as context. Do not let stale memory override an explicit current prompt. "
                "Return JSON only with keys: title, focusAreas, weeks. "
                "focusAreas must be a concise list of concrete skills/topics requested or implied by the user prompt. "
                "weeks must have one item per requested week with keys: theme, actions, project, proof. "
                "actions must be practical bullets. project must be an object with name and deliverable. "
                "Do not expose hidden reasoning. Do not infer protected attributes."
            ),
            payload=str(payload),
            fallback=fallback,
            temperature=0.2,
        )
        return self._valid_roadmap_instruction(result, fallback, duration_weeks)

    def _fallback_roadmap_instruction(self, state: DeepAgentState, duration_weeks: int, fallback_focus: list[str]) -> dict[str, Any]:
        task_instruction = state.get("task_instruction") if isinstance(state.get("task_instruction"), dict) else {}
        instruction_focus = task_instruction.get("focusAreas") if isinstance(task_instruction.get("focusAreas"), list) else []
        prompt_focus = self._focus_from_current_prompt(state["message"])
        focus = self._clean_focus_terms([*[str(item) for item in instruction_focus], *prompt_focus, *fallback_focus], state["message"])[: max(4, min(duration_weeks, 8))]
        if not focus:
            focus = ["job-specific projects", "system design", "interview practice"]
        weeks = []
        for index in range(duration_weeks):
            skill = focus[index % len(focus)]
            weeks.append(
                {
                    "theme": skill.title(),
                    "actions": self._generic_learning_actions(skill, state["message"]),
                    "project": self._generic_project_for_focus(skill, index + 1, state["message"]),
                    "proof": "Committed project work, updated resume bullet, and interview notes.",
                }
            )
        return {
            "title": f"{self._roadmap_duration_label(duration_weeks).title()} roadmap for {', '.join(focus[:3])}",
            "focusAreas": focus,
            "weeks": weeks,
        }

    def _valid_roadmap_instruction(self, result: dict[str, Any], fallback: dict[str, Any], duration_weeks: int) -> dict[str, Any]:
        if not isinstance(result, dict):
            return fallback
        focus = result.get("focusAreas")
        weeks = result.get("weeks")
        if not isinstance(focus, list) or not focus:
            return fallback
        if not isinstance(weeks, list) or not weeks:
            return {**result, "weeks": fallback.get("weeks", [])}
        normalized_weeks = []
        for index, week in enumerate(weeks[:duration_weeks]):
            if not isinstance(week, dict):
                continue
            normalized_weeks.append(
                {
                    "theme": str(week.get("theme") or ""),
                    "actions": week.get("actions") if isinstance(week.get("actions"), list) else [],
                    "project": week.get("project") if isinstance(week.get("project"), dict) else {},
                    "proof": str(week.get("proof") or ""),
                }
            )
        return {**result, "weeks": normalized_weeks or fallback.get("weeks", [])}

    def _focus_from_current_prompt(self, message: str) -> list[str]:
        lower = message.lower()
        segments: list[str] = []
        patterns = [
            r"(?:roadmap|plan)\s+(?:to|for)?\s*(?:learn|become|prepare for)?\s+([^?.!,]+)",
            r"(?:learn|learning)\s+([^?.!,]+)",
            r"(?:project|projects)\s+.*?(?:for|learn|using)\s+([^?.!,]+)",
        ]
        for pattern in patterns:
            match = re.search(pattern, lower)
            if match:
                segments.append(match.group(1))
        if not segments:
            return []
        values: list[str] = []
        for segment in segments:
            values.extend(extract_keywords(segment))
        cleaned: list[str] = []
        for value in values:
            item = str(value).strip()
            key = item.lower()
            if not item or key in self.GENERIC_FOCUS_TERMS:
                continue
            if len(item) < 3 and key not in {"ai", "ml"}:
                continue
            if key not in {existing.lower() for existing in cleaned}:
                cleaned.append(item)
        return cleaned[:10]

    def _normalized_actions(self, value: Any, fallback: list[str]) -> list[str]:
        if isinstance(value, list):
            actions = [str(item).strip() for item in value if str(item).strip()]
            if actions:
                return actions[:5]
        return fallback

    def _normalized_project(self, value: Any, fallback: dict[str, Any]) -> dict[str, Any]:
        if isinstance(value, dict):
            name = str(value.get("name") or "").strip()
            deliverable = str(value.get("deliverable") or "").strip()
            if name or deliverable:
                return {"name": name or str(fallback.get("name") or "Portfolio project"), "deliverable": deliverable or str(fallback.get("deliverable") or "")}
        return fallback

    def _roadmap_duration_weeks(self, message: str) -> int:
        lower = message.lower()
        week_match = re.search(r"\b(\d{1,2})\s*(?:week|weeks)\b", lower)
        if week_match:
            return max(1, min(16, int(week_match.group(1))))
        word_weeks = {
            "one week": 1,
            "two week": 2,
            "three week": 3,
            "four week": 4,
            "six week": 6,
            "eight week": 8,
        }
        for phrase, weeks in word_weeks.items():
            if phrase in lower or f"{phrase}s" in lower:
                return weeks
        month_match = re.search(r"\b(\d{1,2})\s*(?:month|months)\b", lower)
        if month_match:
            return max(4, min(24, int(month_match.group(1)) * 4))
        word_months = {
            "one month": 4,
            "a month": 4,
            "two month": 8,
            "three month": 12,
        }
        for phrase, weeks in word_months.items():
            if phrase in lower or f"{phrase}s" in lower:
                return weeks
        return 8

    def _roadmap_duration_label(self, weeks: int) -> str:
        if weeks == 1:
            return "one-week"
        if weeks == 2:
            return "two-week"
        if weeks == 4:
            return "one-month"
        if weeks == 8:
            return "two-month"
        if weeks % 4 == 0:
            return f"{weeks // 4}-month"
        return f"{weeks}-week"

    def _references_prior_context(self, message: str) -> bool:
        lower = message.lower()
        return any(
            term in lower
            for term in [
                "above",
                "previous",
                "earlier",
                "that list",
                "those skills",
                "these skills",
                "above skills",
                "same skills",
                "the skills",
                "that roadmap",
                "above roadmap",
            ]
        )

    def _roadmap_focus_from_recent_memory(self, state: DeepAgentState) -> list[str]:
        for memory in self._memory_context_items(state, limit=6):
            focus: list[str] = []
            content = memory.get("content") if isinstance(memory, dict) else {}
            if not isinstance(content, dict):
                continue
            ui_summary = content.get("uiSummary") if isinstance(content.get("uiSummary"), dict) else {}
            for key in ["gapSkills", "recommendedSkills", "focusAreas", "weekThemes", "queryTerms"]:
                values = ui_summary.get(key)
                if isinstance(values, list):
                    focus.extend(str(value) for value in values if str(value).strip())
            matches = ui_summary.get("matches")
            if isinstance(matches, list):
                for match in matches[:8]:
                    if not isinstance(match, dict):
                        continue
                    focus.extend(str(skill) for skill in match.get("requiredSkills", []) if str(skill).strip()) if isinstance(match.get("requiredSkills"), list) else None
                    focus.extend(str(skill) for skill in match.get("missingSkills", []) if str(skill).strip()) if isinstance(match.get("missingSkills"), list) else None
                    title = str(match.get("title") or "")
                    if title:
                        focus.extend(extract_keywords(title)[:4])
            target_jobs = ui_summary.get("targetJobs")
            if isinstance(target_jobs, list):
                for job in target_jobs[:6]:
                    if not isinstance(job, dict):
                        continue
                    focus.extend(str(skill) for skill in job.get("requiredSkills", []) if str(skill).strip()) if isinstance(job.get("requiredSkills"), list) else None
                    title = str(job.get("title") or "")
                    if title:
                        focus.extend(extract_keywords(title)[:4])
            answer = str(content.get("answer") or "")
            focus.extend(extract_keywords(answer)[:12])
            cleaned = self._clean_focus_terms(focus, state["message"])[:10]
            if cleaned:
                return cleaned
        return []

    def _recent_memories_newest_first(self, memories: list[Any], limit: int = 6) -> list[dict[str, Any]]:
        indexed: list[tuple[str, int, dict[str, Any]]] = []
        for index, memory in enumerate(memories):
            if not isinstance(memory, dict):
                continue
            created_at = str(memory.get("created_at") or memory.get("createdAt") or "")
            indexed.append((created_at, index, memory))
        indexed.sort(key=lambda item: (item[0], item[1]), reverse=True)
        return [memory for _created_at, _index, memory in indexed[:limit]]

    def _preferred_focus_for_message(self, message: str) -> list[str]:
        return self._focus_from_current_prompt(message)

    def _roadmap_actions(self, skill: str, message: str, instruction: dict[str, Any] | None = None) -> list[str]:
        return self._generic_learning_actions(skill, message)

    def _roadmap_project(self, skill: str, week: int, message: str, instruction: dict[str, Any] | None = None) -> dict[str, Any]:
        return self._generic_project_for_focus(skill, week, message)

    def _generic_learning_actions(self, focus: str, message: str) -> list[str]:
        return [
            f"Study practical {focus} concepts tied to the requested goal.",
            f"Build one small working proof using {focus}, then test or demo it.",
            "Write one measurable portfolio or resume bullet from the work.",
        ]

    def _generic_project_for_focus(self, focus: str, week: int, message: str) -> dict[str, Any]:
        return {
            "name": f"{focus.title()} portfolio sprint {week}",
            "deliverable": f"Build a working feature that proves {focus}, with a README, tests or demo steps, and deployment notes where relevant.",
        }

    def _eligible_jobs_after_roadmap(self, match: dict[str, Any], roadmap: dict[str, Any]) -> list[dict[str, Any]]:
        matches = get_any(match, "matches", default=[])
        if not isinstance(matches, list):
            return []
        focus = [str(item).lower() for item in roadmap.get("focusAreas", []) if str(item).strip()]
        eligible = []
        for item in matches[:8]:
            if not isinstance(item, dict):
                continue
            current_score = item.get("matchScore", 0)
            if not isinstance(current_score, (int, float)):
                current_score = 0
            missing = [str(skill) for skill in item.get("missingSkills", []) if str(skill).strip()] if isinstance(item.get("missingSkills"), list) else []
            covered = [
                skill
                for skill in missing
                if any(focus_item in skill.lower() or skill.lower() in focus_item for focus_item in focus)
            ]
            projected_score = min(95, int(round(current_score)) + 12 + len(covered) * 4)
            eligible.append(
                {
                    "jobId": item.get("jobId"),
                    "title": item.get("title") or "Target job",
                    "companyName": item.get("companyName") or "Company",
                    "currentScore": int(round(current_score)),
                    "projectedScore": projected_score,
                    "coveredGaps": covered[:5],
                    "remainingGaps": [skill for skill in missing if skill not in covered][:5],
                    "whyAfterRoadmap": "The roadmap creates direct project evidence for the missing skills and gives you interview stories tied to this role.",
                }
            )
        eligible.sort(key=lambda job: job["projectedScore"], reverse=True)
        return eligible[:5]

    def _target_role_from_message(self, message: str) -> str:
        lower = message.lower()
        if "senior backend" in lower:
            return "Senior Backend Developer"
        if "senior-level" in lower or "senior level" in lower or "senior roles" in lower:
            return "Senior-level Software Roles"
        if "backend" in lower:
            return "Backend Developer"
        if "ai engineer" in lower or "ai developer" in lower:
            return "AI Engineer"
        return "Target Role"

    def _build_readiness_payload(
        self,
        state: DeepAgentState,
        structured: dict[str, Any],
        analysis: dict[str, Any],
        match: dict[str, Any],
        jobs: list[dict[str, Any]],
    ) -> dict[str, Any]:
        skills = self._clean_focus_terms(get_any(structured, "skills", default=[]), state["message"])
        experience = get_any(structured, "experience", default=[])
        projects = get_any(structured, "projects", default=[])
        achievements_text = flatten_text({"experience": experience, "projects": projects}).lower()
        senior_signals = [
            ("backend_depth", any(skill.lower() in {"python", "java", "c#", "node.js", "fastapi", "django", "postgres", "sql", "redis"} for skill in skills)),
            ("system_design", any(term in achievements_text for term in ["architecture", "scalable", "distributed", "microservice", "system design"])),
            ("ownership", any(term in achievements_text for term in ["led", "owned", "designed", "mentored", "improved", "optimized"])),
            ("measurable_impact", any(ch.isdigit() for ch in achievements_text)),
            ("testing_reliability", any(term in achievements_text for term in ["test", "monitor", "observability", "ci/cd", "deployment"])),
        ]
        matched_signals = [name for name, ok in senior_signals if ok]
        missing_signals = [name for name, ok in senior_signals if not ok]
        match_scores = [item.get("matchScore", 0) for item in get_any(match, "matches", default=[]) if isinstance(item, dict)]
        best_match = max([score for score in match_scores if isinstance(score, (int, float))] or [0])
        analysis_data = analysis.get("data") if isinstance(analysis.get("data"), dict) else {}
        raw_resume_score = analysis.get("score") if isinstance(analysis.get("score"), (int, float)) else analysis_data.get("score", 65)
        resume_score = int(raw_resume_score) if isinstance(raw_resume_score, (int, float)) else 65
        signal_score = round((len(matched_signals) / len(senior_signals)) * 100)
        readiness_score = round(signal_score * 0.5 + min(best_match, 100) * 0.25 + resume_score * 0.25)
        verdict = "Not yet senior-ready" if readiness_score < 65 else "Close, but needs stronger senior evidence" if readiness_score < 80 else "Senior-ready for selected roles"
        focus = self._clean_focus_terms([*missing_signals, *self.SENIOR_BACKEND_FOCUS], state["message"])[:6]
        return {
            "score": readiness_score,
            "verdict": verdict,
            "targetRole": self._target_role_from_message(state["message"]),
            "matchedSignals": matched_signals,
            "missingSignals": missing_signals,
            "bestJobMatchScore": best_match,
            "jobsReviewed": len(jobs),
            "focusAreas": focus,
            "nextSteps": self._readiness_next_steps(focus),
        }

    def _readiness_next_steps(self, focus: list[str]) -> list[str]:
        return [
            f"Create evidence for {item}: project, metric, architecture note, or interview story."
            for item in focus[:5]
        ]

    def _shortlist_payload(self, scores: dict[str, Any], applicants: list[dict[str, Any]]) -> dict[str, Any]:
        rankings = scores.get("rankings") or scores.get("data", {}).get("rankings") or []
        candidate_by_id = {str(applicant.get("candidate_id")): applicant for applicant in applicants if isinstance(applicant, dict)}
        candidates = []
        for ranking in rankings[:10]:
            if not isinstance(ranking, dict):
                continue
            applicant = candidate_by_id.get(str(ranking.get("candidateId"))) or {}
            candidates.append(
                {
                    **ranking,
                    "candidate": applicant.get("users") or {},
                    "resume": applicant.get("resumes") or {},
                }
            )
        return {"candidates": candidates, "jobRequirements": get_any(scores, "data", "jobRequirements", default=[])}

    def _normalized_interview_kit(self, kit: dict[str, Any]) -> dict[str, Any]:
        if not isinstance(kit, dict):
            return {"success": False, "questions": [], "focusAreas": [], "warnings": ["Invalid interview kit shape"]}
        data = kit.get("data") if isinstance(kit.get("data"), dict) else {}
        raw_questions = kit.get("questions") if isinstance(kit.get("questions"), list) else data.get("questions", [])
        questions: list[dict[str, Any]] = []
        for index, item in enumerate(raw_questions if isinstance(raw_questions, list) else []):
            if isinstance(item, str):
                question_text = item.strip()
                source = {}
            elif isinstance(item, dict):
                source = item
                question_text = str(
                    item.get("question")
                    or item.get("prompt")
                    or item.get("text")
                    or item.get("title")
                    or ""
                ).strip()
            else:
                continue
            if not question_text:
                continue
            rubric = source.get("rubric") if isinstance(source, dict) else []
            signals = source.get("expectedSignals") if isinstance(source, dict) else []
            questions.append(
                {
                    "id": str(source.get("id") or f"question_{index + 1}") if isinstance(source, dict) else f"question_{index + 1}",
                    "question": question_text,
                    "type": str(source.get("type") or source.get("category") or "interview") if isinstance(source, dict) else "interview",
                    "difficulty": str(source.get("difficulty") or data.get("difficulty") or "medium") if isinstance(source, dict) else str(data.get("difficulty") or "medium"),
                    "skillTested": str(source.get("skillTested") or source.get("skill_tested") or source.get("focus") or "") if isinstance(source, dict) else "",
                    "rubric": rubric if isinstance(rubric, list) else [],
                    "expectedSignals": signals if isinstance(signals, list) else [],
                }
            )
        focus = kit.get("focusAreas") if isinstance(kit.get("focusAreas"), list) else data.get("focusAreas", [])
        return {
            **kit,
            "data": {**data, "questions": questions, "focusAreas": focus if isinstance(focus, list) else []},
            "questions": questions,
            "focusAreas": focus if isinstance(focus, list) else [],
        }

    def _compose_final_response(self, state: DeepAgentState) -> dict[str, Any]:
        intent = state.get("intent")
        results = state.get("tool_results", {})
        if intent == "candidate_roadmap":
            roadmap = results.get("roadmap") or {}
            eligible_jobs = roadmap.get("eligibleJobsAfterRoadmap") if isinstance(roadmap, dict) else []
            duration_label = roadmap.get("durationLabel") if isinstance(roadmap, dict) else None
            duration_label = str(duration_label or "focused")
            focus_items = roadmap.get("focusAreas") if isinstance(roadmap, dict) and isinstance(roadmap.get("focusAreas"), list) else []
            focus_text = ", ".join(str(item) for item in focus_items[:4] if str(item).strip())
            roadmap_target = focus_text or str(get_any(state, "task_instruction", "target", default="the requested goal"))
            answer = (
                f"I built a {duration_label} roadmap for {roadmap_target} with portfolio projects and estimated which jobs become realistic targets after completing it."
                if isinstance(eligible_jobs, list) and eligible_jobs
                else f"I built a focused {duration_label} roadmap for {roadmap_target} from your profile, available jobs, and recent context."
            )
            return {
                "answer": answer,
                "renderType": "roadmap",
                "uiPayload": roadmap,
                "confidence": 0.86,
            }
        if intent == "candidate_job_match":
            match = results.get("jobMatch") or {}
            match_count = len(match.get("matches", []))
            noun = "job" if match_count == 1 else "jobs"
            mode = str(match.get("mode") or "best_fit")
            if mode == "least_fit":
                answer = f"I ranked the {match_count} least-fit {noun} using your primary resume evidence."
            elif mode == "all_jobs":
                answer = f"I ranked all {match_count} available {noun} using your primary resume evidence."
            else:
                requested = int(match.get("requestedCount") or match_count or 0)
                if requested and requested == match_count:
                    answer = f"I ranked the top {requested} best-fit {noun} using your primary resume evidence."
                else:
                    answer = f"I ranked {match_count} best-fit {noun} using your primary resume evidence."
            return {
                "answer": answer,
                "renderType": "job_matches",
                "uiPayload": match,
                "confidence": match.get("confidence") or 0.8,
            }
        if intent == "candidate_readiness":
            readiness = results.get("readiness") or {}
            return {
                "answer": self._readiness_answer(readiness),
                "renderType": "markdown",
                "uiPayload": {"readiness": readiness},
                "confidence": 0.82,
            }
        if intent == "candidate_project_ideas":
            return {
                "answer": self._project_ideas_answer(state),
                "renderType": "markdown",
                "uiPayload": {"projects": self._ai_project_ideas(state)},
                "confidence": 0.84,
            }
        if intent == "candidate_cover_letter":
            payload = self._cover_letter_payload(state)
            return {
                "answer": self._cover_letter_answer(state, payload),
                "renderType": "markdown",
                "uiPayload": payload,
                "confidence": 0.84 if payload.get("job") else 0.58,
            }
        if intent == "candidate_job_detail":
            job = self._find_job_for_message(state)
            return {
                "answer": self._job_detail_answer(state, job),
                "renderType": "markdown",
                "uiPayload": {"job": job} if job else {"availableJobs": self._jobs_for_candidate(state, state.get("candidate_context") or {})[:10]},
                "confidence": 0.86 if job else 0.62,
            }
        if intent == "candidate_job_gap":
            job = self._find_job_for_message(state)
            return {
                "answer": self._job_gap_answer(state, job),
                "renderType": "markdown",
                "uiPayload": {"job": job, "gapAnalysis": self._job_gap_payload(state, job)} if job else {},
                "confidence": 0.84 if job else 0.62,
            }
        if intent == "candidate_job_search":
            payload = self._job_search_payload(state)
            return {
                "answer": self._job_search_answer(state, payload),
                "renderType": "markdown",
                "uiPayload": payload,
                "confidence": 0.82,
            }
        if intent == "candidate_career_advice":
            payload = self._career_advice_payload(state)
            return {
                "answer": self._career_advice_answer(state, payload),
                "renderType": "markdown",
                "uiPayload": payload,
                "confidence": 0.82,
            }
        if intent == "recruiter_shortlist":
            shortlist = results.get("shortlist") if isinstance(results.get("shortlist"), dict) else {}
            candidate_count = len(shortlist.get("candidates", [])) if isinstance(shortlist.get("candidates"), list) else 0
            return {
                "answer": (
                    f"I ranked {candidate_count} applicant{'s' if candidate_count != 1 else ''} for the selected role and prepared interview focus areas."
                    if candidate_count
                    else "I could not generate a shortlist because no job with applicants was selected or available in your recruiter context."
                ),
                "renderType": "shortlist",
                "uiPayload": {"shortlist": shortlist, "interviewKit": results.get("interviewKit")},
                "confidence": 0.84 if candidate_count else 0.52,
            }
        if intent == "recruiter_interview":
            interview = self._normalized_interview_kit(results.get("interviewKit") or {})
            target = results.get("interviewTarget") if isinstance(results.get("interviewTarget"), dict) else {}
            question_count = len(interview.get("questions", [])) if isinstance(interview.get("questions"), list) else 0
            return {
                "answer": (
                    f"I generated {question_count} interview question{'s' if question_count != 1 else ''}"
                    f" for {target.get('candidateName', 'the top candidate')} against {target.get('jobTitle', 'the selected role')}."
                    if question_count
                    else "I could not generate interview questions because no applicant or job evidence was available in your recruiter context."
                ),
                "renderType": "interview_kit",
                "uiPayload": {**interview, "target": target},
                "confidence": 0.84 if question_count else 0.52,
            }
        if intent == "recruiter_general":
            payload = self._recruiter_structured_payload(state)
            return {
                "answer": str(payload.get("summary") or self._recruiter_general_answer(state)),
                "renderType": str(payload.get("renderType") or "recruiter_summary"),
                "uiPayload": payload,
                "confidence": 0.82,
            }
        return {
            "answer": self._general_answer(state),
            "renderType": "markdown",
            "uiPayload": {"contextSummary": state.get("context_summary"), "memories": state.get("memories", [])[:3]},
            "confidence": 0.74,
        }

    def _general_answer(self, state: DeepAgentState) -> str:
        if state.get("role") in {"recruiter", "admin"}:
            return self._recruiter_general_answer(state)
        message = state["message"].lower()
        if self._wants_job_gap(message):
            return self._job_gap_answer(state, self._find_job_for_message(state))
        if self._wants_job_detail(message):
            return self._job_detail_answer(state, self._find_job_for_message(state))
        if self._asks_job_search(message):
            return self._job_search_answer(state, self._job_search_payload(state))
        if self._asks_career_advice(message):
            return self._career_advice_answer(state, self._career_advice_payload(state))
        if self._wants_project_ideas(message):
            return self._project_ideas_answer(state)
        if self._wants_cover_letter(message):
            return self._cover_letter_answer(state, self._cover_letter_payload(state))
        if self._asks_available_ai_roles(message):
            return self._available_ai_roles_answer(state)
        concept = self._concept_from_message(message)
        if concept:
            return self._concept_answer(concept, state)
        return self._root_synthesis_answer(state)

    def _candidate_structured_resume(self, state: DeepAgentState) -> dict[str, Any]:
        candidate_context = state.get("candidate_context") or {}
        primary = get_any(candidate_context, "primaryResume", default={})
        structured = get_any(primary, "structuredData", "structured_data", default={}) if isinstance(primary, dict) else {}
        return structured if isinstance(structured, dict) else {}

    def _candidate_skill_list(self, state: DeepAgentState) -> list[str]:
        structured = self._candidate_structured_resume(state)
        raw_skills = get_any(structured, "skills", default=[])
        if isinstance(raw_skills, list):
            return unique_list([str(skill).strip() for skill in raw_skills if str(skill).strip()])
        if isinstance(raw_skills, str):
            return unique_list([item.strip() for item in raw_skills.replace("\n", ",").split(",") if item.strip()])
        return []

    def _job_salary_value(self, job: dict[str, Any]) -> int:
        max_salary = get_any(job, "max_salary", "maxSalary", default=0)
        min_salary = get_any(job, "min_salary", "minSalary", default=0)
        try:
            return int(max_salary or min_salary or 0)
        except (TypeError, ValueError):
            return 0

    def _job_search_terms(self, message: str) -> list[str]:
        lower = message.lower()
        aliases = {
            "marketing": ["marketing", "growth", "brand", "content", "seo", "campaign"],
            "sales": ["sales", "business development", "bd", "account executive", "lead generation", "revenue"],
            "hr": ["hr", "human resources", "talent", "recruiting", "recruiter", "people operations", "sourcing"],
            "finance": ["finance", "financial", "accounting", "operations associate"],
            "design": ["design", "designer", "figma", "product design", "ui", "ux"],
            "devops": ["devops", "cloud", "platform", "sre", "infrastructure"],
            "backend": ["backend", "node", "api", "server", "express", "fastapi"],
            "frontend": ["frontend", "react", "next.js", "ui"],
            "mobile": ["mobile", "react native", "flutter", "android", "ios"],
            "ai": ["ai", "machine learning", "ml", "llm", "rag", "langgraph", "openai"],
        }
        terms: list[str] = []
        def query_contains(term: str) -> bool:
            term_lower = term.lower()
            if len(term_lower) <= 3:
                return bool(re.search(rf"(?<![a-z0-9]){re.escape(term_lower)}(?![a-z0-9])", lower))
            return term_lower in lower

        for key, values in aliases.items():
            if query_contains(key) or any(query_contains(value) for value in values):
                terms.extend(values)
        generic = {
            "there",
            "available",
            "related",
            "job",
            "jobs",
            "role",
            "roles",
            "any",
            "show",
            "list",
            "find",
            "have",
            "open",
        }
        terms.extend([word for word in extract_keywords(message) if word not in generic and word not in self.JOB_SEARCH_TERMS])
        return unique_list(terms)[:24]

    def _jobs_matching_terms(self, jobs: list[dict[str, Any]], terms: list[str]) -> list[dict[str, Any]]:
        if not terms:
            return jobs[:12]
        scored: list[tuple[int, dict[str, Any]]] = []
        def contains_term(text: str, term: str) -> bool:
            term_lower = term.lower()
            if len(term_lower) <= 3:
                return bool(re.search(rf"(?<![a-z0-9]){re.escape(term_lower)}(?![a-z0-9])", text))
            return term_lower in text

        for job in jobs:
            title = str(job.get("title") or "").lower()
            company = self._job_company_name(job).lower()
            department = str(job.get("department") or "").lower()
            requirements = " ".join(self._explicit_job_requirements(job)).lower()
            description = str(job.get("description") or "").lower()
            score = 0
            for term in terms:
                if contains_term(title, term):
                    score += 8
                if contains_term(department, term):
                    score += 5
                if contains_term(requirements, term):
                    score += 4
                if contains_term(company, term):
                    score += 2
                if contains_term(description, term):
                    score += 1
            if score >= 4:
                scored.append((score, job))
        scored.sort(key=lambda item: item[0], reverse=True)
        return [job for _, job in scored[:12]]

    def _job_search_payload(self, state: DeepAgentState) -> dict[str, Any]:
        candidate_context = state.get("candidate_context") or {}
        jobs = self._jobs_for_candidate(state, candidate_context)
        terms = self._job_search_terms(state["message"])
        matches = self._jobs_matching_terms(jobs, terms)
        return {
            "queryTerms": terms,
            "totalAvailableJobs": len(jobs),
            "matches": [
                {
                    "id": job.get("id"),
                    "title": job.get("title") or "Untitled role",
                    "companyName": self._job_company_name(job),
                    "location": job.get("location"),
                    "remoteType": get_any(job, "remote_type", "remoteType", default=None),
                    "employmentType": get_any(job, "employment_type", "employmentType", default=None),
                    "salaryMax": get_any(job, "max_salary", "maxSalary", default=None),
                    "requiredSkills": self._explicit_job_requirements(job)[:8],
                }
                for job in matches
            ],
        }

    def _job_search_answer(self, state: DeepAgentState, payload: dict[str, Any]) -> str:
        terms = payload.get("queryTerms") if isinstance(payload.get("queryTerms"), list) else []
        matches = payload.get("matches") if isinstance(payload.get("matches"), list) else []
        term_text = ", ".join(str(term) for term in terms[:6]) or "your request"
        if not matches:
            return (
                f"I checked **{payload.get('totalAvailableJobs', 0)} available jobs** for {term_text} and did not find a clear match.\n\n"
                "Closest next move: ask me for adjacent roles, or broaden the search to operations, customer success, product, design, backend, cloud, or AI roles."
            )
        lines = [
            f"I found **{len(matches)} job{'s' if len(matches) != 1 else ''}** related to {term_text}.",
            "",
        ]
        for job in matches[:8]:
            skills = job.get("requiredSkills") if isinstance(job.get("requiredSkills"), list) else []
            skill_text = ", ".join(str(skill) for skill in skills[:5]) or "review the job description"
            salary = f" | max salary: {job.get('salaryMax')}" if job.get("salaryMax") else ""
            lines.append(f"- **{job.get('title')}** at **{job.get('companyName')}**{salary}: {skill_text}")
        lines.extend(
            [
                "",
                "Next step: ask for a fit comparison and I can rank these roles against your resume.",
            ]
        )
        return "\n".join(lines)

    def _cover_letter_payload(self, state: DeepAgentState) -> dict[str, Any]:
        job = self._select_cover_letter_job(state)
        candidate_context = state.get("candidate_context") or {}
        profile = get_any(candidate_context, "profile", default={})
        resume = self._candidate_structured_resume(state)
        return {
            "job": self._cover_letter_job_summary(job) if job else None,
            "candidate": {
                "name": get_any(resume, "full_name", "name", default=get_any(candidate_context, "user", "fullName", default="")),
                "headline": get_any(profile, "headline", default=""),
                "summary": get_any(resume, "summary", "professional_summary", default=get_any(profile, "summary", default="")),
                "skills": self._candidate_skill_list(state)[:16],
                "projects": get_any(resume, "projects", default=[])[:5] if isinstance(get_any(resume, "projects", default=[]), list) else [],
                "experience": get_any(resume, "experience", "work_experience", default=[])[:5] if isinstance(get_any(resume, "experience", "work_experience", default=[]), list) else [],
            },
        }

    def _cover_letter_job_summary(self, job: dict[str, Any]) -> dict[str, Any]:
        return {
            "id": job.get("id"),
            "title": job.get("title") or "Untitled role",
            "companyName": self._job_company_name(job),
            "description": str(job.get("description") or "")[:1800],
            "requiredSkills": self._explicit_job_requirements(job)[:12],
            "niceToHaveSkills": get_any(job, "nice_to_have_skills", "niceToHaveSkills", default=[])[:10]
            if isinstance(get_any(job, "nice_to_have_skills", "niceToHaveSkills", default=[]), list)
            else [],
        }

    def _select_cover_letter_job(self, state: DeepAgentState) -> dict[str, Any] | None:
        from_memory = self._job_from_recent_match_memory(state)
        if from_memory:
            return from_memory
        direct = self._find_job_for_message(state)
        if direct:
            return direct
        candidate_context = state.get("candidate_context") or {}
        jobs = self._jobs_for_candidate(state, candidate_context)
        if not jobs:
            return None
        structured = get_any(get_any(candidate_context, "primaryResume", default={}), "structuredData", default={})
        match = self.tools.match_jobs(structured if isinstance(structured, dict) else {}, jobs, limit=min(5, len(jobs)))
        matches = match.get("matches") if isinstance(match, dict) and isinstance(match.get("matches"), list) else []
        if matches:
            job_id = str(get_any(matches[0], "jobId", "job_id", "id", default="") or "")
            if job_id:
                for job in jobs:
                    if str(job.get("id") or "") == job_id:
                        return job
            title = str(get_any(matches[0], "title", default="") or "").lower()
            company = str(get_any(matches[0], "companyName", "company", default="") or "").lower()
            for job in jobs:
                if title and title == str(job.get("title") or "").lower() and (not company or company == self._job_company_name(job).lower()):
                    return job
        return jobs[0]

    def _job_from_recent_match_memory(self, state: DeepAgentState) -> dict[str, Any] | None:
        jobs = self._jobs_for_candidate(state, state.get("candidate_context") or {})
        if not jobs:
            return None
        by_id = {str(job.get("id")): job for job in jobs if job.get("id")}
        for memory in self._memory_context_items(state, limit=8):
            content = memory.get("content") if isinstance(memory, dict) else {}
            if not isinstance(content, dict):
                continue
            ui_summary = content.get("uiSummary") if isinstance(content.get("uiSummary"), dict) else {}
            matches = ui_summary.get("matches")
            if not isinstance(matches, list):
                continue
            for match in matches:
                if not isinstance(match, dict):
                    continue
                job_id = str(get_any(match, "jobId", "job_id", "id", default="") or "")
                if job_id and job_id in by_id:
                    return by_id[job_id]
                title = str(get_any(match, "title", default="") or "").lower()
                company = str(get_any(match, "companyName", "company", default="") or "").lower()
                for job in jobs:
                    same_title = title and title == str(job.get("title") or "").lower()
                    same_company = not company or company == self._job_company_name(job).lower()
                    if same_title and same_company:
                        return job
        return None

    def _cover_letter_answer(self, state: DeepAgentState, payload: dict[str, Any]) -> str:
        job = payload.get("job") if isinstance(payload.get("job"), dict) else None
        candidate = payload.get("candidate") if isinstance(payload.get("candidate"), dict) else {}
        if not job:
            return (
                "I can write the cover letter, but I could not load an available job from your current context.\n\n"
                "Ask me to rank jobs first, or mention a specific role/company name, then I will tailor the letter to that job."
            )
        title = str(job.get("title") or "the role")
        company = str(job.get("companyName") or "your company")
        skills = [str(skill) for skill in candidate.get("skills", [])[:8] if str(skill).strip()] if isinstance(candidate.get("skills"), list) else []
        required = [str(skill) for skill in job.get("requiredSkills", [])[:8] if str(skill).strip()] if isinstance(job.get("requiredSkills"), list) else []
        overlap = [skill for skill in skills if skill.lower() in {req.lower() for req in required}]
        fallback = {
            "letter": "\n\n".join(
                [
                    f"Dear {company} Hiring Team,",
                    f"I am writing to apply for the {title} position at {company}. My background combines hands-on software development, API integration, and practical product execution, and I am interested in contributing that experience to your team.",
                    f"In my recent work, I have built projects using {', '.join(skills[:6]) or 'modern software technologies'}. The role's focus on {', '.join(required[:5]) or 'building reliable products'} aligns with the kind of engineering work I want to deepen.",
                    "I would bring a practical, ownership-driven approach: understanding the product goal, shipping working features, improving reliability, and communicating tradeoffs clearly. I am especially motivated by roles where I can turn technical requirements into usable product outcomes.",
                    f"Thank you for considering my application. I would welcome the opportunity to discuss how my background can support the {title} role at {company}.",
                    "Sincerely,\n[Your Name]",
                ]
            )
        }
        result = CachedOpenAIJsonClient().complete_json(
            system_prompt=(
                "You are a HireOS career writing agent. Write a concise, professional cover letter for the selected job. "
                "Use only provided candidate and job evidence. Do not invent employers, degrees, protected attributes, or years of experience. "
                "Return JSON only with key letter."
            ),
            payload=str(
                {
                    "userPrompt": state["message"],
                    "job": job,
                    "candidate": candidate,
                    "matchedSkills": overlap,
                    "requirements": required,
                }
            ),
            fallback=fallback,
            temperature=0.35,
        )
        letter = result.get("letter") if isinstance(result, dict) else None
        if isinstance(letter, str) and letter.strip():
            return letter.strip()
        return str(fallback["letter"])

    def _career_growth_job_score(self, state: DeepAgentState, job: dict[str, Any]) -> int:
        resume_terms = self._resume_skill_terms(state)
        requirements = self._explicit_job_requirements(job)
        job_text = flatten_text(
            {
                "title": job.get("title"),
                "department": job.get("department"),
                "description": job.get("description"),
                "requirements": requirements,
            }
        ).lower()
        job_terms = set(extract_keywords(job_text))
        overlap = len(job_terms & resume_terms)
        salary_score = min(self._job_salary_value(job) // 5000, 40)
        technical_terms = {
            "engineer",
            "developer",
            "backend",
            "frontend",
            "full stack",
            "mobile",
            "cloud",
            "devops",
            "platform",
            "data",
            "ai",
            "machine learning",
            "software",
            "api",
        }
        technical_score = 25 if any(term in job_text for term in technical_terms) else 0
        return salary_score + (overlap * 12) + technical_score

    def _career_advice_payload(self, state: DeepAgentState) -> dict[str, Any]:
        candidate_context = state.get("candidate_context") or {}
        jobs = self._jobs_for_candidate(state, candidate_context)
        skills = self._candidate_skill_list(state)
        resume_terms = self._resume_skill_terms(state)
        scored_jobs = [(self._career_growth_job_score(state, job), job) for job in jobs]
        scored_jobs.sort(key=lambda item: item[0], reverse=True)
        focus_jobs = [job for score, job in scored_jobs if score > 0][:8]
        if not focus_jobs:
            focus_jobs = sorted(jobs, key=lambda job: len(self._explicit_job_requirements(job)), reverse=True)[:8]
        missing: list[str] = []
        matched: list[str] = []
        for job in focus_jobs:
            for requirement in self._explicit_job_requirements(job)[:8]:
                terms = {requirement.lower(), *extract_keywords(requirement)}
                if terms & resume_terms:
                    matched.append(requirement)
                else:
                    missing.append(requirement)
        return {
            "currentSkills": skills[:16],
            "targetJobs": [
                {
                    "id": job.get("id"),
                    "title": job.get("title") or "Untitled role",
                    "companyName": self._job_company_name(job),
                    "salaryMax": self._job_salary_value(job),
                    "requiredSkills": self._explicit_job_requirements(job)[:8],
                }
                for job in focus_jobs
            ],
            "matchedSkills": unique_list(matched)[:10],
            "recommendedSkills": unique_list(missing)[:10],
        }

    def _career_advice_answer(self, state: DeepAgentState, payload: dict[str, Any]) -> str:
        current_skills = payload.get("currentSkills") if isinstance(payload.get("currentSkills"), list) else []
        recommended = payload.get("recommendedSkills") if isinstance(payload.get("recommendedSkills"), list) else []
        matched = payload.get("matchedSkills") if isinstance(payload.get("matchedSkills"), list) else []
        target_jobs = payload.get("targetJobs") if isinstance(payload.get("targetJobs"), list) else []
        if not recommended and not target_jobs:
            return self._root_synthesis_answer(state)
        skill_lines = "\n".join(f"- **{skill}**" for skill in recommended[:8]) or "- Keep strengthening your current core skills with measurable project evidence."
        matched_lines = ", ".join(str(skill) for skill in matched[:6]) or "your current resume skills"
        job_lines = []
        for job in target_jobs[:5]:
            salary = f" | max salary: {job.get('salaryMax')}" if job.get("salaryMax") else ""
            job_lines.append(f"- **{job.get('title')}** at **{job.get('companyName')}**{salary}")
        return "\n".join(
            [
                "## Skills to learn for higher salary growth",
                "",
                f"Your visible strengths already include: {', '.join(str(skill) for skill in current_skills[:8]) or matched_lines}.",
                "",
                "Based on higher-value/open roles in the current job database, prioritize:",
                skill_lines,
                "",
                "Roles these skills move you toward:",
                "\n".join(job_lines) if job_lines else "- No salary-ranked roles were available, so I used requirement-heavy roles as the target.",
                "",
                "Best next step: build one portfolio proof for the top 2 skills, then update your resume with measurable deployment, scale, or business-impact bullets.",
            ]
        )

    def _recruiter_jobs(self, state: DeepAgentState) -> list[dict[str, Any]]:
        context = state.get("recruiter_context") or {}
        jobs = get_any(context, "jobs", "availableJobs", default=[])
        return [job for job in jobs if isinstance(job, dict)] if isinstance(jobs, list) else []

    def _recruiter_applicants(self, state: DeepAgentState) -> list[dict[str, Any]]:
        context = state.get("recruiter_context") or {}
        applicants = get_any(context, "applicants", "applications", default=[])
        return [applicant for applicant in applicants if isinstance(applicant, dict)] if isinstance(applicants, list) else []

    def _applicant_name(self, applicant: dict[str, Any]) -> str:
        user = get_any(applicant, "users", "candidate", default={})
        if isinstance(user, dict):
            return str(user.get("full_name") or user.get("fullName") or user.get("email") or "Candidate")
        return "Candidate"

    def _applicant_skills(self, applicant: dict[str, Any]) -> list[str]:
        resume = get_any(applicant, "resumes", "resume", default={})
        structured = get_any(resume, "structured_data", "structuredData", default={}) if isinstance(resume, dict) else {}
        skills = get_any(structured, "skills", default=[]) if isinstance(structured, dict) else []
        return [str(skill).strip() for skill in skills if str(skill).strip()] if isinstance(skills, list) else []

    def _applicant_structured_resume(self, applicant: dict[str, Any]) -> dict[str, Any]:
        resume = get_any(applicant, "resumes", "resume", default={})
        structured = get_any(resume, "structured_data", "structuredData", default={}) if isinstance(resume, dict) else {}
        return structured if isinstance(structured, dict) else {}

    def _recruiter_jobs_with_applicants(self, state: DeepAgentState) -> list[dict[str, Any]]:
        jobs = self._recruiter_jobs(state)
        count_by_job = self._recruiter_applicant_count_by_job(state)
        output = []
        for job in jobs:
            count = int(job.get("applicantCount") or count_by_job.get(str(job.get("id") or ""), 0) or 0)
            if count > 0:
                output.append({**job, "applicantCount": count})
        return output

    def _recruiter_applicant_count_by_job(self, state: DeepAgentState) -> dict[str, int]:
        count_by_job: dict[str, int] = {}
        for applicant in self._recruiter_applicants(state):
            job_id = str(applicant.get("job_id") or applicant.get("jobId") or "")
            if job_id:
                count_by_job[job_id] = count_by_job.get(job_id, 0) + 1
        return count_by_job

    def _recruiter_job_applicant_count(self, state: DeepAgentState, job: dict[str, Any]) -> int:
        count_by_job = self._recruiter_applicant_count_by_job(state)
        return int(count_by_job.get(str(job.get("id") or ""), 0) or job.get("applicantCount") or 0)

    def _most_active_recruiter_job_id(self, state: DeepAgentState) -> str | None:
        jobs = self._recruiter_jobs_with_applicants(state)
        if not jobs:
            return None
        most_active = max(jobs, key=lambda job: int(job.get("applicantCount") or 0))
        job_id = most_active.get("id")
        return str(job_id) if job_id else None

    def _asks_recruiter_candidate_ranking(self, lower_message: str) -> bool:
        if self._asks_recruiter_applicant_insight(lower_message):
            return False
        ranking_terms = [
            "strongest",
            "best applicant",
            "best applicants",
            "best candidate",
            "best candidates",
            "best suitable",
            "most suitable",
            "top applicant",
            "top applicants",
            "top candidate",
            "top candidates",
            "rank applicant",
            "rank applicants",
            "rank candidate",
            "rank candidates",
            "shortlist",
        ]
        if any(term in lower_message for term in ranking_terms):
            return True
        return "fit" in lower_message and any(term in lower_message for term in ["applicant", "candidate"])

    def _asks_recruiter_applicant_insight(self, lower_message: str) -> bool:
        if self._asks_recruiter_all_applicant_scores(lower_message):
            return False
        has_person_context = any(term in lower_message for term in ["applicant", "candidate", "person", "resume"])
        has_score_context = any(term in lower_message for term in ["score", "rating", "rate", "evaluate", "match", "fit"])
        return has_person_context and has_score_context

    def _asks_recruiter_all_applicant_scores(self, lower_message: str) -> bool:
        has_score_context = any(term in lower_message for term in ["score", "scores", "rating", "rate", "rank", "ranking"])
        has_all_context = any(term in lower_message for term in ["all", "every", "each"])
        has_applicant_context = any(term in lower_message for term in ["applicant", "applicants", "candidate", "candidates"])
        has_job_context = any(term in lower_message for term in ["job", "jobs", "role", "roles", "applied"])
        return has_score_context and has_all_context and has_applicant_context and has_job_context

    def _asks_recruiter_jobs_with_applicants(self, lower_message: str) -> bool:
        asks_job_list = any(term in lower_message for term in ["job", "jobs", "available", "open", "list", "those"])
        asks_applied_jobs = any(
            term in lower_message
            for term in ["applied", "application", "applications", "applicant", "candidate", "with applicants", "where candidates", "has applied", "have applied"]
        )
        return asks_job_list and asks_applied_jobs and not self._asks_recruiter_candidate_ranking(lower_message)

    def _asks_recruiter_max_applicant_jobs(self, lower_message: str) -> bool:
        asks_jobs = any(term in lower_message for term in ["job", "jobs", "role", "roles"])
        asks_applicants = any(term in lower_message for term in ["applicant", "applicants", "application", "applications"])
        asks_max = any(term in lower_message for term in ["maximum", "max", "most", "highest", "largest", "top"])
        return asks_jobs and asks_applicants and asks_max

    def _recruiter_max_applicant_jobs_payload(self, state: DeepAgentState) -> dict[str, Any]:
        jobs = self._recruiter_jobs_with_applicants(state)
        if not jobs:
            return {
                "renderType": "recruiter_jobs",
                "summary": "I do not see any jobs with applicants in your current recruiter context.",
                "title": "Most Applied Jobs",
                "jobs": [],
            }
        max_count = max(int(job.get("applicantCount") or 0) for job in jobs)
        max_jobs = [job for job in jobs if int(job.get("applicantCount") or 0) == max_count]
        max_jobs.sort(key=lambda job: str(job.get("title") or ""))
        return {
            "renderType": "recruiter_jobs",
            "summary": (
                f"{len(max_jobs)} job{'s' if len(max_jobs) != 1 else ''} currently tie for the most applicants with {max_count} applicant{'s' if max_count != 1 else ''}."
                if len(max_jobs) > 1
                else f"{max_jobs[0].get('title', 'This role')} has the most applicants with {max_count} applicant{'s' if max_count != 1 else ''}."
            ),
            "title": "Most Applied Jobs",
            "jobs": [
                {
                    "id": job.get("id"),
                    "title": job.get("title") or "Untitled role",
                    "companyName": self._job_company_name(job),
                    "status": job.get("status"),
                    "department": job.get("department"),
                    "location": job.get("location"),
                    "applicantCount": job.get("applicantCount", 0),
                    "requiredSkills": self._explicit_job_requirements(job)[:6],
                }
                for job in max_jobs
            ],
        }

    def _recruiter_ranked_applicants_payload(self, state: DeepAgentState) -> dict[str, Any]:
        applicants = self._recruiter_applicants(state)
        jobs_by_id = {str(job.get("id")): job for job in self._recruiter_jobs(state)}
        candidates = []
        for applicant in applicants:
            job = jobs_by_id.get(str(applicant.get("job_id") or applicant.get("jobId") or ""))
            skills = self._applicant_skills(applicant)
            requirements = self._explicit_job_requirements(job) if job else []
            requirement_set = {req.lower() for req in requirements}
            matched = [skill for skill in skills if skill.lower() in requirement_set]
            fit_signal = (len(matched) * 10) + min(len(skills), 10)
            candidates.append(
                {
                    "id": str(
                        applicant.get("id")
                        or applicant.get("application_id")
                        or f"{applicant.get('candidate_id') or self._applicant_name(applicant)}-{applicant.get('job_id') or applicant.get('jobId') or 'job'}"
                    ),
                    "name": self._applicant_name(applicant),
                    "status": applicant.get("status"),
                    "jobTitle": job.get("title") if job else "Unknown job",
                    "companyName": self._job_company_name(job) if job else "Company",
                    "skills": skills[:8],
                    "matchedSkills": matched[:6],
                    "fitSignal": fit_signal,
                }
            )
        candidates.sort(key=lambda item: int(item.get("fitSignal") or 0), reverse=True)
        return {
            "renderType": "recruiter_applicants",
            "summary": f"I ranked {len(candidates)} applicant{'s' if len(candidates) != 1 else ''} from your current recruiter context.",
            "title": "Strongest Applicants",
            "candidates": candidates[:10],
        }

    def _recruiter_all_applicant_scores_payload(self, state: DeepAgentState) -> dict[str, Any]:
        applicants = self._recruiter_applicants(state)
        jobs_by_id = {str(job.get("id")): job for job in self._recruiter_jobs(state)}
        rows: list[dict[str, Any]] = []
        applicants_by_job: dict[str, list[dict[str, Any]]] = {}
        for applicant in applicants:
            job_id = str(applicant.get("job_id") or applicant.get("jobId") or "")
            if job_id:
                applicants_by_job.setdefault(job_id, []).append(applicant)

        for job_id, job_applicants in applicants_by_job.items():
            job = jobs_by_id.get(job_id) or {}
            score_result = self.tools.score_candidates(job, job_applicants)
            rankings = score_result.get("rankings") or get_any(score_result, "data", "rankings", default=[]) or []
            ranking_by_candidate = {
                str(ranking.get("candidateId") or ""): ranking
                for ranking in rankings
                if isinstance(ranking, dict)
            }
            for applicant in job_applicants:
                candidate_id = str(applicant.get("candidate_id") or applicant.get("candidateId") or "")
                ranking = ranking_by_candidate.get(candidate_id, {})
                matched = ranking.get("matchedRequirements") if isinstance(ranking.get("matchedRequirements"), list) else []
                missing = ranking.get("missingRequirements") if isinstance(ranking.get("missingRequirements"), list) else []
                rows.append(
                    {
                        "id": str(applicant.get("id") or f"{candidate_id}-{job_id}"),
                        "name": self._applicant_name(applicant),
                        "status": applicant.get("status"),
                        "jobTitle": job.get("title") or "Unknown job",
                        "companyName": self._job_company_name(job) if job else "Company",
                        "skills": self._applicant_skills(applicant)[:8],
                        "matchedSkills": [str(item) for item in matched[:8]],
                        "missingSkills": [str(item) for item in missing[:8]],
                        "score": int(ranking.get("score") or 0),
                        "fitSignal": int(ranking.get("score") or 0),
                        "concerns": ranking.get("concerns") if isinstance(ranking.get("concerns"), list) else [],
                        "interviewFocus": ranking.get("interviewFocus") if isinstance(ranking.get("interviewFocus"), list) else [],
                    }
                )

        rows.sort(key=lambda item: int(item.get("score") or 0), reverse=True)
        return {
            "renderType": "recruiter_applicants",
            "summary": f"I scored {len(rows)} applicant-job application{'s' if len(rows) != 1 else ''} from your recruiter context.",
            "title": "Applicant Scores",
            "candidates": rows[:20],
        }

    def _recruiter_applicant_insight_payload(self, state: DeepAgentState) -> dict[str, Any]:
        applicant = self._find_recruiter_applicant_for_message(state)
        if not applicant:
            return {
                "renderType": "recruiter_summary",
                "summary": "I could not find a matching applicant in your current recruiter context. Ask with the candidate name and role, or refresh recruiter context.",
                "title": "Applicant Not Found",
                "stats": {"jobs": len(self._recruiter_jobs(state)), "applicants": len(self._recruiter_applicants(state)), "jobsWithApplicants": len(self._recruiter_jobs_with_applicants(state))},
                "jobs": [],
            }
        job = self._find_recruiter_job_for_message(state) or self._recruiter_job_for_applicant(state, applicant) or {}
        score_result = self.tools.score_candidates(job, [applicant])
        rankings = score_result.get("rankings") or get_any(score_result, "data", "rankings", default=[]) or []
        ranking = rankings[0] if rankings and isinstance(rankings[0], dict) else {}
        skills = self._applicant_skills(applicant)
        matched = ranking.get("matchedRequirements") if isinstance(ranking.get("matchedRequirements"), list) else []
        missing = ranking.get("missingRequirements") if isinstance(ranking.get("missingRequirements"), list) else []
        candidate = {
            "id": str(applicant.get("id") or applicant.get("application_id") or f"{applicant.get('candidate_id') or self._applicant_name(applicant)}-{job.get('id') or applicant.get('job_id') or 'job'}"),
            "name": self._applicant_name(applicant),
            "status": applicant.get("status"),
            "jobTitle": job.get("title") or "Unknown job",
            "companyName": self._job_company_name(job) if job else "Company",
            "skills": skills[:8],
            "matchedSkills": [str(item) for item in matched[:8]],
            "missingSkills": [str(item) for item in missing[:8]],
            "score": int(ranking.get("score") or 0),
            "fitSignal": int(ranking.get("score") or 0),
            "concerns": ranking.get("concerns") if isinstance(ranking.get("concerns"), list) else [],
            "interviewFocus": ranking.get("interviewFocus") if isinstance(ranking.get("interviewFocus"), list) else [],
        }
        return {
            "renderType": "recruiter_applicants",
            "summary": (
                f"{candidate['name']} scores {candidate['score']}/100 for {candidate['jobTitle']} at {candidate['companyName']}."
                if candidate["score"]
                else f"I found {candidate['name']} for {candidate['jobTitle']} at {candidate['companyName']}, but there was not enough structured resume evidence to produce a confident score."
            ),
            "title": "Applicant Score",
            "candidates": [candidate],
        }

    def _recruiter_job_for_applicant(self, state: DeepAgentState, applicant: dict[str, Any]) -> dict[str, Any] | None:
        job_id = str(applicant.get("job_id") or applicant.get("jobId") or "")
        if not job_id:
            return None
        for job in self._recruiter_jobs(state):
            if str(job.get("id") or "") == job_id:
                return job
        return None

    def _recruiter_interview_target(self, state: DeepAgentState) -> dict[str, Any]:
        shortlist = get_any(state.get("tool_results", {}), "shortlist", default={})
        candidates = shortlist.get("candidates") if isinstance(shortlist, dict) else []
        if isinstance(candidates, list) and candidates:
            first = candidates[0] if isinstance(candidates[0], dict) else {}
            resume = get_any(first, "resume", default={})
            structured = get_any(resume, "structured_data", "structuredData", default={}) if isinstance(resume, dict) else {}
            focus = self._clean_focus_terms(get_any(first, "interviewFocus", default=[]), state["message"])
            job = state.get("job") if isinstance(state.get("job"), dict) else {}
            if not focus:
                focus = self._explicit_job_requirements(job)[:8]
            return {
                "candidateName": self._applicant_name({"users": get_any(first, "candidate", default={})}),
                "job": job,
                "jobTitle": job.get("title") or "selected role",
                "structuredResume": structured if isinstance(structured, dict) else {},
                "focusAreas": focus or extract_keywords(state["message"])[:5],
            }

        jobs = self._recruiter_jobs(state)
        applicants = self._recruiter_applicants(state)
        selected_applicant = self._find_recruiter_applicant_for_message(state)
        selected_job = self._find_recruiter_job_for_message(state)
        if selected_applicant and not selected_job:
            selected_job = self._recruiter_job_for_applicant(state, selected_applicant)

        if not selected_job:
            active_job_id = self._most_active_recruiter_job_id(state)
            selected_job = next((job for job in jobs if str(job.get("id") or "") == str(active_job_id)), None)
        if not selected_job and jobs:
            selected_job = jobs[0]

        job_applicants = applicants
        if selected_job:
            job_id = str(selected_job.get("id") or "")
            scoped = [applicant for applicant in applicants if str(applicant.get("job_id") or applicant.get("jobId") or "") == job_id]
            if scoped:
                job_applicants = scoped

        ranking: dict[str, Any] = {}
        if not selected_applicant and selected_job and job_applicants:
            scores = self.tools.score_candidates(selected_job, job_applicants)
            rankings = scores.get("rankings") or get_any(scores, "data", "rankings", default=[]) or []
            ranking = rankings[0] if isinstance(rankings, list) and rankings and isinstance(rankings[0], dict) else {}
            ranking_candidate_id = str(ranking.get("candidateId") or "")
            selected_applicant = next(
                (
                    applicant
                    for applicant in job_applicants
                    if str(applicant.get("candidate_id") or applicant.get("candidateId") or "") == ranking_candidate_id
                ),
                job_applicants[0],
            )
        elif selected_applicant and selected_job:
            scores = self.tools.score_candidates(selected_job, [selected_applicant])
            rankings = scores.get("rankings") or get_any(scores, "data", "rankings", default=[]) or []
            ranking = rankings[0] if isinstance(rankings, list) and rankings and isinstance(rankings[0], dict) else {}

        if not selected_applicant and applicants:
            selected_applicant = applicants[0]
            if not selected_job:
                selected_job = self._recruiter_job_for_applicant(state, selected_applicant)

        job = selected_job or {}
        applicant = selected_applicant or {}
        focus_seed: list[Any] = []
        for key in ["interviewFocus", "missingRequirements", "matchedRequirements"]:
            values = ranking.get(key) if isinstance(ranking, dict) else []
            if isinstance(values, list):
                focus_seed.extend(values)
        focus_seed.extend(self._explicit_job_requirements(job)[:8])
        focus_seed.extend(self._applicant_skills(applicant)[:6])
        focus = self._clean_focus_terms([str(item) for item in focus_seed], state["message"])[:10]
        if not focus:
            focus = self._clean_focus_terms(extract_keywords(flatten_text(job) or state["message"]), state["message"])[:6]

        return {
            "candidateName": self._applicant_name(applicant) if applicant else "top candidate",
            "job": job,
            "jobTitle": job.get("title") or "selected role",
            "structuredResume": self._applicant_structured_resume(applicant),
            "focusAreas": focus,
            "score": ranking.get("score") if isinstance(ranking, dict) else None,
        }

    def _find_recruiter_applicant_for_message(self, state: DeepAgentState) -> dict[str, Any] | None:
        applicants = self._recruiter_applicants(state)
        if not applicants:
            return None
        lower = state["message"].lower()
        scored: list[tuple[int, dict[str, Any]]] = []
        for applicant in applicants:
            name = self._applicant_name(applicant).lower()
            job = self._recruiter_job_for_applicant(state, applicant) or {}
            job_title = str(job.get("title") or "").lower()
            company = self._job_company_name(job).lower() if job else ""
            score = 0
            if name and name in lower:
                score += 80
            else:
                score += sum(12 for token in name.split() if len(token) > 2 and token in lower)
            if job_title and job_title in lower:
                score += 35
            else:
                score += sum(5 for token in job_title.replace("-", " ").split() if len(token) > 2 and token in lower)
            if company and company in lower:
                score += 20
            scored.append((score, applicant))
        scored.sort(key=lambda item: item[0], reverse=True)
        return scored[0][1] if scored and scored[0][0] > 0 else None

    def _find_recruiter_job_for_message(self, state: DeepAgentState) -> dict[str, Any] | None:
        lower = state["message"].lower()
        scored: list[tuple[int, dict[str, Any]]] = []
        for job in self._recruiter_jobs(state):
            title = str(job.get("title") or "").lower()
            company = self._job_company_name(job).lower()
            score = 0
            if title and title in lower:
                score += 80
            else:
                score += sum(6 for token in title.replace("-", " ").split() if len(token) > 2 and token in lower)
            if company and company in lower:
                score += 25
            scored.append((score, job))
        scored.sort(key=lambda item: item[0], reverse=True)
        return scored[0][1] if scored and scored[0][0] > 0 else None

    def _recruiter_structured_payload(self, state: DeepAgentState) -> dict[str, Any]:
        lower = state["message"].lower()
        if self._asks_recruiter_max_applicant_jobs(lower):
            return self._recruiter_max_applicant_jobs_payload(state)

        if self._asks_recruiter_all_applicant_scores(lower):
            return self._recruiter_all_applicant_scores_payload(state)

        if self._asks_recruiter_applicant_insight(lower):
            return self._recruiter_applicant_insight_payload(state)

        if self._asks_recruiter_candidate_ranking(lower):
            return self._recruiter_ranked_applicants_payload(state)

        if self._asks_recruiter_jobs_with_applicants(lower):
            jobs = self._recruiter_jobs_with_applicants(state)
            return {
                "renderType": "recruiter_jobs",
                "summary": f"I found {len(jobs)} job{'s' if len(jobs) != 1 else ''} with candidate applications.",
                "title": "Jobs With Applicants",
                "jobs": [
                    {
                        "id": job.get("id"),
                        "title": job.get("title") or "Untitled role",
                        "companyName": self._job_company_name(job),
                        "status": job.get("status"),
                        "department": job.get("department"),
                        "location": job.get("location"),
                        "applicantCount": job.get("applicantCount", 0),
                        "requiredSkills": self._explicit_job_requirements(job)[:6],
                    }
                    for job in jobs
                ],
            }

        if any(term in lower for term in ["missing", "lack", "without"]) and any(term in lower for term in ["kubernetes", "aws", "skill", "skills"]):
            requested = [term for term in ["kubernetes", "aws", "docker", "python", "react", "node", "fastapi"] if term in lower]
            if not requested:
                requested = extract_keywords(state["message"])[:5]
            rows = []
            for applicant in self._recruiter_applicants(state):
                skills = {skill.lower() for skill in self._applicant_skills(applicant)}
                missing = [skill for skill in requested if skill.lower() not in skills]
                if missing:
                    rows.append(
                        {
                            "name": self._applicant_name(applicant),
                            "status": applicant.get("status"),
                            "missingSkills": missing,
                            "currentSkills": self._applicant_skills(applicant)[:8],
                            "jobId": applicant.get("job_id"),
                        }
                    )
            return {
                "renderType": "recruiter_skill_gaps",
                "summary": f"I checked candidates for missing {', '.join(requested)}.",
                "title": "Candidate Skill Gaps",
                "requestedSkills": requested,
                "candidates": rows[:12],
            }

        jobs = self._recruiter_jobs(state)
        applicants = self._recruiter_applicants(state)
        active_jobs = self._recruiter_jobs_with_applicants(state)
        return {
            "renderType": "recruiter_summary",
            "summary": "I loaded your recruiter workspace context.",
            "title": "Recruiter Workspace",
            "stats": {
                "jobs": len(jobs),
                "applicants": len(applicants),
                "jobsWithApplicants": len(active_jobs),
            },
            "jobs": [
                {
                    "id": job.get("id"),
                    "title": job.get("title") or "Untitled role",
                    "companyName": self._job_company_name(job),
                    "status": job.get("status"),
                    "applicantCount": self._recruiter_job_applicant_count(state, job),
                }
                for job in jobs[:8]
            ],
        }

    def _recruiter_general_answer(self, state: DeepAgentState) -> str:
        lower = state["message"].lower()
        if self._asks_recruiter_max_applicant_jobs(lower):
            payload = self._recruiter_max_applicant_jobs_payload(state)
            jobs = payload.get("jobs") if isinstance(payload.get("jobs"), list) else []
            if not jobs:
                return str(payload.get("summary") or "I do not see any jobs with applicants in your current recruiter context.")
            lines = [str(payload.get("summary") or "Most applied jobs:"), ""]
            for job in jobs:
                if isinstance(job, dict):
                    lines.append(f"- **{job.get('title', 'Untitled role')}** at **{job.get('companyName', 'Company')}** - {job.get('applicantCount', 0)} applicant(s)")
            return "\n".join(lines)

        if self._asks_recruiter_all_applicant_scores(lower):
            payload = self._recruiter_all_applicant_scores_payload(state)
            candidates = payload.get("candidates") if isinstance(payload.get("candidates"), list) else []
            if not candidates:
                return "I do not see applicant-job applications in your current recruiter context."
            lines = [str(payload.get("summary") or "Applicant scores:"), ""]
            for candidate in candidates[:10]:
                if not isinstance(candidate, dict):
                    continue
                matched = candidate.get("matchedSkills") if isinstance(candidate.get("matchedSkills"), list) else []
                missing = candidate.get("missingSkills") if isinstance(candidate.get("missingSkills"), list) else []
                lines.append(
                    f"- **{candidate.get('name', 'Candidate')}** for **{candidate.get('jobTitle', 'Unknown job')}** at **{candidate.get('companyName', 'Company')}**: "
                    f"**{candidate.get('score', 0)}/100**. Matched: {', '.join(str(item) for item in matched[:5]) or 'no direct matches'}; "
                    f"missing: {', '.join(str(item) for item in missing[:5]) or 'none'}."
                )
            return "\n".join(lines)

        if self._asks_recruiter_applicant_insight(lower):
            payload = self._recruiter_applicant_insight_payload(state)
            candidates = payload.get("candidates") if isinstance(payload.get("candidates"), list) else []
            candidate = candidates[0] if candidates and isinstance(candidates[0], dict) else {}
            if not candidate:
                return str(payload.get("summary") or "I could not find that applicant in your current recruiter context.")
            matched = candidate.get("matchedSkills") if isinstance(candidate.get("matchedSkills"), list) else []
            missing = candidate.get("missingSkills") if isinstance(candidate.get("missingSkills"), list) else []
            concerns = candidate.get("concerns") if isinstance(candidate.get("concerns"), list) else []
            return "\n".join(
                [
                    f"**{candidate.get('name', 'Candidate')} - {candidate.get('score', 0)}/100**",
                    "",
                    f"Role: **{candidate.get('jobTitle', 'Unknown job')}** at **{candidate.get('companyName', 'Company')}**",
                    f"Matched evidence: {', '.join(str(item) for item in matched[:6]) or 'not enough direct requirement overlap in structured resume data'}",
                    f"Missing / weaker areas: {', '.join(str(item) for item in missing[:6]) or 'no major missing requirements found'}",
                    f"Concerns: {', '.join(str(item) for item in concerns[:4]) or 'review resume evidence before final decision'}",
                ]
            )

        if self._asks_recruiter_candidate_ranking(lower):
            payload = self._recruiter_ranked_applicants_payload(state)
            candidates = payload.get("candidates", []) if isinstance(payload.get("candidates"), list) else []
            if not candidates:
                return "I do not see applicants in your current recruiter context yet. Upload/apply candidates to a job, then I can rank them."
            lines = [f"Strongest applicants I can see from your current context ({len(candidates)} shown):", ""]
            for candidate in candidates:
                skills = candidate.get("skills") if isinstance(candidate.get("skills"), list) else []
                matched = candidate.get("matchedSkills") if isinstance(candidate.get("matchedSkills"), list) else []
                lines.append(
                    f"- **{candidate.get('name', 'Candidate')}** for **{candidate.get('jobTitle', 'Unknown job')}** at **{candidate.get('companyName', 'Company')}**"
                    f" - matched: {', '.join(matched[:6]) or 'review resume evidence'}; skills: {', '.join(skills[:6]) or 'no structured skills saved'}"
                )
            return "\n".join(lines)

        if self._asks_recruiter_jobs_with_applicants(lower):
            jobs = self._recruiter_jobs_with_applicants(state)
            if not jobs:
                return "I do not see any jobs with applicants in your current recruiter context."
            lines = [f"I found **{len(jobs)} job{'s' if len(jobs) != 1 else ''}** with at least one candidate application.", ""]
            for job in jobs:
                lines.append(f"- **{job.get('title', 'Untitled role')}** at **{self._job_company_name(job)}** - {job.get('applicantCount', 0)} applicant(s)")
            return "\n".join(lines)

        if any(term in lower for term in ["missing", "lack", "without"]) and any(term in lower for term in ["kubernetes", "aws", "skill", "skills"]):
            applicants = self._recruiter_applicants(state)
            requested = [term for term in ["kubernetes", "aws", "docker", "python", "react", "node", "fastapi"] if term in lower]
            if not requested:
                requested = extract_keywords(state["message"])[:5]
            missing_rows = []
            for applicant in applicants:
                skills = {skill.lower() for skill in self._applicant_skills(applicant)}
                missing = [skill for skill in requested if skill.lower() not in skills]
                if missing:
                    missing_rows.append((self._applicant_name(applicant), missing))
            if not missing_rows:
                return f"I checked the applicant pool and did not find candidates missing {', '.join(requested)} from their saved resume skills."
            lines = [f"Candidates missing **{', '.join(requested)}** from saved resume skills:", ""]
            for name, missing in missing_rows[:12]:
                lines.append(f"- **{name}**: missing {', '.join(missing)}")
            return "\n".join(lines)

        return self._recruiter_root_synthesis_answer(state)

    def _recruiter_root_synthesis_answer(self, state: DeepAgentState) -> str:
        jobs = self._recruiter_jobs(state)
        applicants = self._recruiter_applicants(state)
        fallback = "\n".join(
            [
                "I looked at your recruiter workspace.",
                "",
                f"Open/scoped jobs in context: **{len(jobs)}**",
                f"Applicants in context: **{len(applicants)}**",
                "",
                "You can ask me to list jobs with applicants, find candidates missing skills, compare applicants, or generate a shortlist for a specific job.",
            ]
        )
        result = CachedOpenAIJsonClient().complete_json(
            system_prompt=(
                "You are the HireOS recruiter assistant. Answer the recruiter directly using only scoped recruiter jobs and applicants. "
                "Do not use candidate career-coach wording. Include job titles, company names, candidate names, and applicant counts when relevant. "
                "Return JSON only with keys: answer, confidence."
            ),
            payload=str(
                {
                    "userQuestion": state.get("message"),
                    "jobs": [
                        {
                            "id": job.get("id"),
                            "title": job.get("title"),
                            "company": self._job_company_name(job),
                            "status": job.get("status"),
                            "applicantCount": job.get("applicantCount"),
                            "requiredSkills": self._explicit_job_requirements(job)[:8],
                        }
                        for job in jobs[:30]
                    ],
                    "applicants": [
                        {
                            "name": self._applicant_name(applicant),
                            "jobId": applicant.get("job_id"),
                            "status": applicant.get("status"),
                            "skills": self._applicant_skills(applicant)[:10],
                        }
                        for applicant in applicants[:40]
                    ],
                    "fallbackAnswer": fallback,
                }
            ),
            fallback={},
            temperature=0.2,
        )
        answer = result.get("answer") if isinstance(result, dict) else None
        return answer.strip() if isinstance(answer, str) and answer.strip() else fallback

    def _root_synthesis_answer(self, state: DeepAgentState) -> str:
        deterministic = self._deterministic_context_answer(state)
        llm_answer = self._llm_root_answer(state, deterministic)
        return llm_answer or deterministic

    def _deterministic_context_answer(self, state: DeepAgentState) -> str:
        candidate_context = state.get("candidate_context") or {}
        jobs = self._jobs_for_candidate(state, candidate_context)
        skills = self._candidate_skill_list(state)
        relevant_jobs = self._filter_jobs_for_message(jobs, state["message"])[:5] if jobs else []
        lines = [
            "I looked at your profile and the current job database.",
            "",
            f"Your visible skills: {', '.join(skills[:10]) or 'no structured skills saved yet'}.",
        ]
        if relevant_jobs:
            lines.extend(["", "Relevant jobs I found:"])
            for job in relevant_jobs:
                lines.append(f"- **{job.get('title', 'Untitled role')}** at **{self._job_company_name(job)}**")
        elif jobs:
            lines.extend(["", f"There are **{len(jobs)} open jobs** in context. Ask for a role/category and I can filter them."])
        lines.extend(
            [
                "",
                "Practical next move: ask for a specific role/category, a salary-growth plan, resume gaps, or a job-by-job match and I will use your profile plus the available jobs.",
            ]
        )
        return "\n".join(lines)

    def _llm_root_answer(self, state: DeepAgentState, fallback_answer: str) -> str | None:
        candidate_context = state.get("candidate_context") or {}
        jobs = self._jobs_for_candidate(state, candidate_context)
        payload = {
            "userQuestion": state.get("message"),
            "profile": get_any(candidate_context, "profile", default={}),
            "resumeSkills": self._candidate_skill_list(state)[:20],
            "availableJobs": [
                {
                    "title": job.get("title"),
                    "company": self._job_company_name(job),
                    "department": job.get("department"),
                    "location": job.get("location"),
                    "salaryMax": get_any(job, "max_salary", "maxSalary", default=None),
                    "requiredSkills": self._explicit_job_requirements(job)[:8],
                }
                for job in jobs[:20]
            ],
            "recentMemory": self._memory_context_items(state, limit=3),
            "fallbackAnswer": fallback_answer,
        }
        result = CachedOpenAIJsonClient().complete_json(
            system_prompt=(
                "You are the HireOS root career agent. Answer the user's question directly using the provided resume/profile/job context. "
                "Do not expose hidden reasoning. Do not invent jobs or companies. If jobs are relevant, include role and company names. "
                "Do not mention protected attributes. Return JSON with keys: answer, confidence."
            ),
            payload=str(payload),
            fallback={},
            temperature=0.2,
        )
        answer = result.get("answer") if isinstance(result, dict) else None
        if isinstance(answer, str) and answer.strip():
            return answer.strip()
        return None

    def _asks_available_ai_roles(self, lower_message: str) -> bool:
        asks_count = any(term in lower_message for term in ["how many", "count", "available", "are there"])
        asks_ai = any(term in lower_message for term in ["ai role", "ai roles", "ai engineer", "ai jobs", "ml role", "machine learning"])
        asks_jobs = any(term in lower_message for term in ["job", "jobs", "jjob", "jjobs", "roles", "available"])
        return asks_count and asks_ai and asks_jobs

    def _available_ai_roles_answer(self, state: DeepAgentState) -> str:
        candidate_context = state.get("candidate_context") or {}
        jobs = self._jobs_for_candidate(state, candidate_context)
        ai_jobs = self._ai_role_jobs(jobs)
        total = len(ai_jobs)
        if not total:
            return (
                f"I checked the {len(jobs)} available jobs in your HireOS context and did not find a clearly AI-focused role right now.\n\n"
                "Search terms checked: AI Engineer, ML Engineer, machine learning, LLM, LangChain, LangGraph, RAG, embeddings, OpenAI, and vector search."
            )
        lines = [
            f"I found **{total} AI-focused role{'s' if total != 1 else ''}** in the {len(jobs)} available jobs.",
            "",
            "Strongest AI-role matches:",
        ]
        for job in ai_jobs[:8]:
            title = str(job.get("title") or "Untitled role")
            company = self._job_company_name(job)
            requirements = extract_job_requirements(job)
            skill_text = ", ".join(requirements[:5]) if requirements else "review full job description"
            lines.append(f"- **{title}** at {company}: {skill_text}")
        lines.extend(
            [
                "",
                "Based on your current profile, the fastest path is to build evidence for Python AI services, LangGraph/LangChain agent workflows, RAG with embeddings, and evaluation/testing.",
            ]
        )
        return "\n".join(lines)

    def _ai_role_jobs(self, jobs: list[dict[str, Any]]) -> list[dict[str, Any]]:
        ai_terms = {
            "ai",
            "artificial intelligence",
            "machine learning",
            "ml",
            "llm",
            "rag",
            "langchain",
            "langgraph",
            "openai",
            "embedding",
            "embeddings",
            "vector search",
            "model",
            "prompt",
            "agent",
        }
        matched = []
        for job in jobs:
            title = str(job.get("title") or "").lower()
            haystack = flatten_text(
                {
                    "title": job.get("title"),
                    "description": job.get("description"),
                    "requirements": extract_job_requirements(job),
                    "skills": get_any(job, "required_skills", "requiredSkills", "skills", default=[]),
                }
            ).lower()
            score = 0
            for term in ai_terms:
                if term in title:
                    score += 4
                elif term in haystack:
                    score += 1
            if score:
                matched.append((score, job))
        matched.sort(key=lambda item: item[0], reverse=True)
        return [job for _, job in matched]

    def _job_company_name(self, job: dict[str, Any]) -> str:
        direct = get_any(job, "companyName", "company_name", default="")
        if isinstance(direct, str) and direct.strip():
            return direct.strip()
        company = get_any(job, "companies", "company", default={})
        if isinstance(company, dict):
            name = company.get("name")
            if name:
                return str(name)
        if isinstance(company, list):
            for item in company:
                if isinstance(item, dict) and item.get("name"):
                    return str(item["name"])
                if isinstance(item, str) and item.strip():
                    return item.strip()
        if isinstance(company, str) and company.strip():
            return company.strip()
        return "Company"

    def _find_job_for_message(self, state: DeepAgentState) -> dict[str, Any] | None:
        candidate_context = state.get("candidate_context") or {}
        jobs = self._jobs_for_candidate(state, candidate_context)
        if not jobs:
            return None
        message = state.get("message", "")
        message_lower = message.lower()
        message_keywords = set(extract_keywords(message))
        scored: list[tuple[int, dict[str, Any]]] = []
        for job in jobs:
            title = str(job.get("title") or "")
            company = self._job_company_name(job)
            title_keywords = set(extract_keywords(title))
            company_keywords = set(extract_keywords(company))
            requirements = extract_job_requirements(job)
            haystack = flatten_text(
                {
                    "title": title,
                    "company": company,
                    "description": job.get("description"),
                    "requirements": requirements,
                    "department": job.get("department"),
                }
            ).lower()
            score = 0
            score += len(message_keywords & title_keywords) * 8
            score += len(message_keywords & company_keywords) * 8
            score += len(message_keywords & set(extract_keywords(haystack))) * 2
            if title and title.lower() in message_lower:
                score += 20
            normalized_company = "".join(ch for ch in company.lower() if ch.isalnum())
            normalized_message = "".join(ch for ch in message_lower if ch.isalnum())
            if normalized_company and normalized_company in normalized_message:
                score += 20
            # Handles common misspellings such as Infotech/Infortech when the brand word matches.
            if company_keywords and any(token in message_keywords for token in company_keywords):
                score += 10
            if score:
                scored.append((score, job))
        if not scored:
            return None
        scored.sort(key=lambda item: item[0], reverse=True)
        return scored[0][1]

    def _explicit_job_requirements(self, job: dict[str, Any]) -> list[str]:
        raw = get_any(job, "required_skills", "requiredSkills", "requirements", default=[])
        if isinstance(raw, list):
            return unique_list([str(item).strip() for item in raw if str(item).strip()])
        if isinstance(raw, str) and raw.strip():
            return unique_list([part.strip() for part in raw.replace("\n", ",").split(",") if part.strip()])
        return extract_job_requirements(job)[:10]

    def _resume_skill_terms(self, state: DeepAgentState) -> set[str]:
        candidate_context = state.get("candidate_context") or {}
        resume = get_any(candidate_context, "primaryResume", default={})
        structured = get_any(resume, "structuredData", "structured_data", default={}) if isinstance(resume, dict) else {}
        raw_skills = get_any(structured, "skills", default=[])
        skill_terms: set[str] = set()
        if isinstance(raw_skills, list):
            for skill in raw_skills:
                text = str(skill).strip()
                if text:
                    skill_terms.add(text.lower())
                    skill_terms.update(extract_keywords(text))
        return skill_terms

    def _job_gap_payload(self, state: DeepAgentState, job: dict[str, Any] | None) -> dict[str, Any]:
        if not job:
            return {"matched": [], "missingRequired": [], "missingNiceToHave": [], "scoreToReach": []}
        resume_terms = self._resume_skill_terms(state)
        required = self._explicit_job_requirements(job)
        nice_to_have = get_any(job, "nice_to_have_skills", "niceToHaveSkills", default=[])
        if not isinstance(nice_to_have, list):
            nice_to_have = []

        def has_skill(skill: str) -> bool:
            terms = {skill.lower(), *extract_keywords(skill)}
            return bool(terms & resume_terms)

        matched = [skill for skill in required if has_skill(skill)]
        missing_required = [skill for skill in required if not has_skill(skill)]
        missing_nice = [str(skill) for skill in nice_to_have if str(skill).strip() and not has_skill(str(skill))]
        score_to_reach = unique_list([*missing_required, *missing_nice])[:10]
        return {
            "matched": matched,
            "missingRequired": missing_required,
            "missingNiceToHave": missing_nice,
            "scoreToReach": score_to_reach,
        }

    def _job_gap_answer(self, state: DeepAgentState, job: dict[str, Any] | None) -> str:
        if not job:
            return self._job_detail_answer(state, None)
        title = str(job.get("title") or "Untitled role")
        company = self._job_company_name(job)
        payload = self._job_gap_payload(state, job)
        matched = payload["matched"]
        missing_required = payload["missingRequired"]
        missing_nice = payload["missingNiceToHave"]
        score_to_reach = payload["scoreToReach"]
        missing_lines = "\n".join(f"- {skill}" for skill in missing_required) if missing_required else "- No required-skill gaps found from your saved resume skills."
        nice_lines = "\n".join(f"- {skill}" for skill in missing_nice[:8]) if missing_nice else "- No nice-to-have gaps found."
        matched_lines = "\n".join(f"- {skill}" for skill in matched[:8]) if matched else "- Your saved resume does not explicitly match the required skills yet."
        plan_lines = "\n".join(
            f"- Build one proof item for **{skill}**: small project, deployment note, command/demo, or measurable resume bullet."
            for skill in score_to_reach[:6]
        ) or "- Keep strengthening evidence for the matched requirements."
        return "\n".join(
            [
                f"## Skill gaps for {title} at {company}",
                "",
                "### Already visible in your resume",
                matched_lines,
                "",
                "### Missing required skills",
                missing_lines,
                "",
                "### Nice-to-have skills to improve your score",
                nice_lines,
                "",
                "### What to learn for a stronger match",
                plan_lines,
            ]
        )

    def _job_detail_answer(self, state: DeepAgentState, job: dict[str, Any] | None) -> str:
        candidate_context = state.get("candidate_context") or {}
        jobs = self._jobs_for_candidate(state, candidate_context)
        if not job:
            suggestions = []
            for available in jobs[:8]:
                suggestions.append(f"- **{available.get('title', 'Untitled role')}** at {self._job_company_name(available)}")
            suggestion_text = "\n".join(suggestions) if suggestions else "- No available jobs were loaded in context."
            return (
                "I could not find the exact job from your available jobs context.\n\n"
                "Available jobs I can inspect:\n"
                f"{suggestion_text}"
            )

        title = str(job.get("title") or "Untitled role")
        company = self._job_company_name(job)
        location = str(job.get("location") or "").strip()
        remote_type = str(get_any(job, "remote_type", "remoteType", default="") or "").strip()
        employment_type = str(get_any(job, "employment_type", "employmentType", default="") or "").strip()
        seniority = str(job.get("seniority") or "").strip()
        department = str(job.get("department") or "").strip()
        description = str(job.get("description") or "No detailed description is saved for this job yet.").strip()
        required = self._explicit_job_requirements(job)
        nice_to_have = get_any(job, "nice_to_have_skills", "niceToHaveSkills", default=[])
        if not isinstance(nice_to_have, list):
            nice_to_have = []
        salary_min = get_any(job, "min_salary", "minSalary", default=None)
        salary_max = get_any(job, "max_salary", "maxSalary", default=None)

        metadata = []
        for label, value in [
            ("Company", company),
            ("Location", location),
            ("Remote type", remote_type),
            ("Employment", employment_type),
            ("Seniority", seniority),
            ("Department", department),
        ]:
            if value:
                metadata.append(f"- {label}: {value}")
        if salary_min or salary_max:
            salary = f"{salary_min or 'not set'} - {salary_max or 'not set'}"
            metadata.append(f"- Salary range: {salary}")

        required_lines = "\n".join(f"- {skill}" for skill in required[:12]) if required else "- No explicit required skills are saved."
        nice_lines = "\n".join(f"- {skill}" for skill in nice_to_have[:10]) if nice_to_have else "- No nice-to-have skills are saved."

        return "\n".join(
            [
                f"## {title} at {company}",
                "",
                "### Job details",
                "\n".join(metadata) if metadata else "- No metadata is saved for this job.",
                "",
                "### Description",
                description,
                "",
                "### Required skills",
                required_lines,
                "",
                "### Nice to have",
                nice_lines,
            ]
        )

    def _has_recent_ai_engineering_context(self, state: DeepAgentState) -> bool:
        haystack = f"{state.get('message', '')} {state.get('goal', '')} {flatten_text(self._memory_context_items(state, limit=6))}".lower()
        return any(term in haystack for term in ["ai engineer", "ai engineering", "ai roadmap", "machine learning", "langgraph", "langchain", "rag", "openai"])

    def _ai_project_ideas(self, state: DeepAgentState) -> list[dict[str, Any]]:
        focus = self._project_focus_areas(state)
        candidate_context = state.get("candidate_context") or {}
        resume = get_any(candidate_context, "primaryResume", default={})
        structured = get_any(resume, "structuredData", default={}) if isinstance(resume, dict) else {}
        skills = [str(skill) for skill in get_any(structured, "skills", default=[]) if str(skill).strip()] if isinstance(get_any(structured, "skills", default=[]), list) else []
        fallback = [
            {
                "name": f"{(focus[0] if focus else 'Career skill').title()} portfolio project",
                "stack": ", ".join(focus[:5]) or ", ".join(skills[:5]) or "Relevant tools for the requested goal",
                "build": f"Build one working demo that combines {', '.join(focus[:4]) if focus else 'the requested skills'} into a realistic product workflow.",
                "proves": focus[:5] or skills[:5] or ["practical execution", "testing", "documentation"],
            },
            {
                "name": "Production-quality extension",
                "stack": ", ".join(unique_list([*focus[:4], "tests", "deployment"])) or "Core stack, tests, deployment",
                "build": "Add authentication, persistence, tests, deployment notes, and a clear README so the demo looks real to a recruiter.",
                "proves": ["product thinking", "testing", "deployment", "maintainability"],
            },
            {
                "name": "Interview story project",
                "stack": ", ".join(focus[:5]) or "Requested skill stack",
                "build": "Create a smaller second demo focused on one hard technical tradeoff and document what you would improve next.",
                "proves": ["technical judgment", "tradeoff explanation", "portfolio clarity"],
            },
        ]
        result = CachedOpenAIJsonClient().complete_json(
            system_prompt=(
                "You are the HireOS root career agent. Generate project ideas for the user's current prompt. "
                "Use focus areas, profile skills, and recent roadmap memory as context, but current prompt wins. "
                "Return JSON only with key projects. projects must be an array of objects with name, stack, build, proves. "
                "Do not expose hidden reasoning. Do not invent jobs or companies."
            ),
            payload=str(
                {
                    "userPrompt": state["message"],
                    "focusAreas": focus,
                    "resumeSkills": skills[:16],
                    "recentMemory": self._memory_context_items(state, limit=5),
                    "fallbackProjects": fallback,
                }
            ),
            fallback={"projects": fallback},
            temperature=0.3,
        )
        projects = result.get("projects") if isinstance(result, dict) else None
        if not isinstance(projects, list):
            return fallback
        normalized = []
        for item in projects[:5]:
            if not isinstance(item, dict):
                continue
            normalized.append(
                {
                    "name": str(item.get("name") or "Portfolio project"),
                    "stack": str(item.get("stack") or ", ".join(focus[:5]) or "Relevant stack"),
                    "build": str(item.get("build") or "Build a working demo with tests and README."),
                    "proves": [str(value) for value in item.get("proves", [])[:6] if str(value).strip()] if isinstance(item.get("proves"), list) else focus[:5],
                }
            )
        return normalized or fallback

    def _project_ideas_answer(self, state: DeepAgentState) -> str:
        projects = self._ai_project_ideas(state)
        focus = self._project_focus_areas(state)
        focus_text = ", ".join(focus[:6]) if focus else "the latest roadmap"
        lines = [
            f"Here are concrete demo projects for **{focus_text}**. Build **one polished project deeply** first, then add smaller portfolio extensions.",
            "",
        ]
        for index, project in enumerate(projects, start=1):
            proves = ", ".join(project["proves"][:5])
            lines.extend(
                [
                    f"## {index}. {project['name']}",
                    f"Stack: {project['stack']}",
                    f"Build: {project['build']}",
                    f"Proves: {proves}",
                    "",
                ]
            )
        lines.extend(
            [
                f"Best first project for you: **{projects[0]['name']}**.",
                "It should connect the roadmap skills into one demo with measurable behavior, tests, and a clear README.",
            ]
        )
        return "\n".join(lines)

    def _project_focus_areas(self, state: DeepAgentState) -> list[str]:
        task_instruction = state.get("task_instruction") if isinstance(state.get("task_instruction"), dict) else {}
        instruction_focus = task_instruction.get("focusAreas") if isinstance(task_instruction.get("focusAreas"), list) else []
        focus = self._clean_focus_terms([str(item) for item in instruction_focus], state["message"])
        if focus:
            return focus[:8]
        if bool(task_instruction.get("usePriorContext")) or self._references_prior_context(state["message"]):
            memory_focus = self._roadmap_focus_from_recent_memory(state)
            if memory_focus:
                return memory_focus[:8]
        preferred = self._preferred_focus_for_message(state["message"])
        if preferred:
            return preferred[:8]
        return []

    def _concept_from_message(self, lower_message: str) -> str | None:
        if not any(term in lower_message for term in ["what is", "explain", "define", "meaning of", "how is", "different from", "difference between", "compare"]):
            return None
        concepts = [
            ("ai agent", "AI agent"),
            ("agentic", "AI agent"),
            ("agent", "AI agent"),
            ("kubernetes", "Kubernetes"),
            ("k8s", "Kubernetes"),
            ("docker", "Docker"),
            ("ci/cd", "CI/CD"),
            ("cicd", "CI/CD"),
            ("terraform", "Terraform"),
            ("langgraph", "LangGraph"),
            ("langchain", "LangChain"),
            ("vector search", "vector search"),
            ("openai api", "OpenAI API"),
            ("embeddings", "embeddings"),
            ("embedding", "embeddings"),
            ("rag", "RAG"),
        ]
        for key, value in concepts:
            if key in lower_message:
                return value
        return None

    def _concept_answer(self, concept: str, state: DeepAgentState) -> str:
        if concept == "Kubernetes":
            return (
                "**Kubernetes** is a platform for running and managing containerized applications in production.\n\n"
                "In simple terms: Docker packages an app into containers; Kubernetes runs those containers across servers, keeps them healthy, restarts failed containers, scales them, and manages service networking.\n\n"
                "For the DevOps Engineer role, learn:\n"
                "- Pods, Deployments, Services, and Ingress.\n"
                "- ConfigMaps and Secrets.\n"
                "- Rolling deployments and rollbacks.\n"
                "- Health checks, logs, and monitoring.\n"
                "- Basic Helm and Kubernetes manifests.\n\n"
                "A good demo project: deploy a FastAPI or Node.js app with Docker, Kubernetes manifests, environment config, health checks, and a simple CI/CD pipeline."
            )
        if concept == "Docker":
            return (
                "**Docker** packages an application and its dependencies into a container so it runs consistently across local, staging, and production environments.\n\n"
                "For DevOps roles, you should know Dockerfiles, images, containers, volumes, networks, docker compose, and how to optimize builds."
            )
        if concept == "CI/CD":
            return (
                "**CI/CD** means Continuous Integration and Continuous Delivery/Deployment. It automates testing, building, and releasing code.\n\n"
                "For DevOps roles, learn GitHub Actions or GitLab CI, build pipelines, test gates, environment variables, deployment approvals, rollback strategy, and release monitoring."
            )
        if concept == "Terraform":
            return (
                "**Terraform** is infrastructure-as-code. It lets you define cloud infrastructure in version-controlled configuration files instead of manually clicking around a dashboard.\n\n"
                "For DevOps roles, learn providers, resources, variables, outputs, state, modules, plans, and safe apply workflows."
            )
        if concept == "AI agent":
            return (
                "**An AI agent** is an AI system that can understand a goal, decide what steps are needed, use tools, keep state, and return a result with evidence.\n\n"
                "A normal chatbot mostly answers from one prompt. An agent can do work across a workflow.\n\n"
                "In HireOS, a useful agent can:\n"
                "- Load your resume/profile context.\n"
                "- Search available jobs.\n"
                "- Read a specific job description.\n"
                "- Compare your skills against requirements.\n"
                "- Build a roadmap, interview plan, or job ranking.\n"
                "- Save compact memory so follow-up questions have context.\n\n"
                "LangChain helps define tools and model calls. LangGraph helps run the agent as a stateful workflow with planning, routing, subagents, and visible execution events."
            )
        if concept == "LangChain":
            return (
                "**LangChain** is a Python/JavaScript framework for building LLM applications with reusable pieces like prompts, model calls, retrievers, memory, and tools.\n\n"
                "For your AI Engineer goal, use it to connect an LLM to real workflow components: resume data, job descriptions, vector search, and structured tool calls.\n\n"
                "In HireOS terms:\n"
                "- LangChain helps wrap model calls, prompts, retrievers, and tools.\n"
                "- LangGraph handles the deeper agent workflow: state, planning, branching, retries, and visible execution steps.\n"
                "- A strong portfolio project would combine both: a career coach that loads your resume, searches jobs, compares gaps, and returns a roadmap with evidence."
            )
        if concept == "LangGraph":
            return (
                "**LangGraph** is a framework for building stateful AI agents as graphs. Each node can plan, load context, call tools, evaluate results, or compose the final answer.\n\n"
                "It is useful for HireOS because the agent should not be a single chatbot prompt. It should load your resume, inspect jobs, call matchers, remember context, and show the workflow trace."
            )
        if concept == "RAG":
            return (
                "**RAG** means Retrieval-Augmented Generation. The app retrieves relevant documents or records first, then gives those records to the LLM so the answer is grounded in evidence.\n\n"
                "For HireOS, RAG can retrieve matching jobs, resume sections, candidate evidence, and interview notes before the AI writes an answer."
            )
        if concept == "embeddings":
            return (
                "**Embeddings** are numeric vectors that represent meaning. Similar text gets similar vectors, which lets you search by meaning instead of exact keywords.\n\n"
                "In HireOS, embeddings can match resumes to jobs, find similar candidates, and retrieve relevant resume evidence for recruiter or candidate chat."
            )
        if concept == "vector search":
            return (
                "**Vector search** finds records by semantic similarity using embeddings. It is how an AI system can find jobs similar to your resume even when the wording is different."
            )
        if concept == "OpenAI API":
            return (
                "**OpenAI API** lets your backend or AI-Service call models for structured extraction, scoring explanations, interview questions, and agent reasoning.\n\n"
                "In this project, OpenAI calls should stay inside AI-Service and return validated JSON to the backend."
            )
        context_summary = state.get("context_summary") or "I loaded your scoped HireOS context."
        return f"{context_summary}\n\nI can explain {concept} in the context of your AI Engineer roadmap."

    def _readiness_answer(self, readiness: dict[str, Any]) -> str:
        focus = readiness.get("focusAreas") if isinstance(readiness.get("focusAreas"), list) else []
        next_steps = readiness.get("nextSteps") if isinstance(readiness.get("nextSteps"), list) else []
        matched = readiness.get("matchedSignals") if isinstance(readiness.get("matchedSignals"), list) else []
        missing = readiness.get("missingSignals") if isinstance(readiness.get("missingSignals"), list) else []
        return (
            f"## {readiness.get('verdict', 'Readiness assessment')}\n\n"
            f"Readiness score: **{readiness.get('score', 0)}/100** for **{readiness.get('targetRole', 'the target role')}**.\n\n"
            f"Matched senior signals: {', '.join(str(item).replace('_', ' ') for item in matched) or 'limited explicit evidence'}.\n\n"
            f"Missing senior signals: {', '.join(str(item).replace('_', ' ') for item in missing) or 'no major gaps detected'}.\n\n"
            f"Priority focus: {', '.join(str(item) for item in focus[:5]) or 'senior project evidence'}.\n\n"
            "Next steps:\n"
            + "\n".join(f"- {step}" for step in next_steps[:5])
        )
