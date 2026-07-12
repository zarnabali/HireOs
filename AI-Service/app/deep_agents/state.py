from __future__ import annotations

from typing import Any, Literal, TypedDict


class DeepAgentState(TypedDict, total=False):
    run_id: str
    thread_id: str | None
    user_id: str
    role: Literal["candidate", "recruiter", "admin"]
    company_ids: list[str]
    message: str
    context: dict[str, Any]
    intent: str
    goal: str
    task_instruction: dict[str, Any]
    plan: list[dict[str, Any]]
    events: list[dict[str, Any]]
    memories: list[dict[str, Any]]
    candidate_context: dict[str, Any]
    recruiter_context: dict[str, Any]
    job: dict[str, Any]
    applicants: list[dict[str, Any]]
    tool_results: dict[str, Any]
    context_summary: str
    final_response: dict[str, Any]
    warnings: list[str]
    review_required: bool
    status: Literal["pending", "running", "success", "failed"]
    error: dict[str, Any]
