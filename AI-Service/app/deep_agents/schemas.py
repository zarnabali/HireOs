from __future__ import annotations

from typing import Any, Literal

from pydantic import BaseModel, ConfigDict, Field


AgentRole = Literal["candidate", "recruiter", "admin"]


class DeepAgentChatRequest(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    thread_id: str | None = Field(default=None, alias="threadId")
    user_id: str = Field(alias="userId")
    role: AgentRole
    company_ids: list[str] = Field(default_factory=list, alias="companyIds")
    message: str
    context: dict[str, Any] = Field(default_factory=dict)
    candidate_context: dict[str, Any] = Field(default_factory=dict, alias="candidateContext")
    recruiter_context: dict[str, Any] = Field(default_factory=dict, alias="recruiterContext")
    memories: list[dict[str, Any]] = Field(default_factory=list)


class PlanStep(BaseModel):
    id: str
    title: str
    agent: str
    tool: str | None = None
    status: Literal["pending", "running", "completed", "failed", "skipped"] = "pending"
    summary: str = ""


class AgentEvent(BaseModel):
    id: str
    run_id: str = Field(alias="runId")
    thread_id: str | None = Field(default=None, alias="threadId")
    type: str
    node: str
    label: str
    status: Literal["pending", "running", "completed", "failed", "skipped"]
    summary: str = ""
    metadata: dict[str, Any] = Field(default_factory=dict)


class DeepAgentChatResponse(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    success: bool
    run_id: str = Field(alias="runId")
    thread_id: str | None = Field(default=None, alias="threadId")
    role: AgentRole
    intent: str
    answer: str
    render_type: str = Field(alias="renderType")
    ui_payload: dict[str, Any] = Field(default_factory=dict, alias="uiPayload")
    plan: list[PlanStep] = Field(default_factory=list)
    trace: list[AgentEvent] = Field(default_factory=list)
    context_summary: str = Field(default="", alias="contextSummary")
    memory_updated: bool = Field(default=False, alias="memoryUpdated")
    confidence: float = 0.0
    warnings: list[str] = Field(default_factory=list)
    review_required: bool = Field(default=False, alias="reviewRequired")
    error: dict[str, Any] | None = None
