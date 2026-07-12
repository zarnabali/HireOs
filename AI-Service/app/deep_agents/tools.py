from __future__ import annotations

from typing import Any

from app.clients.backend_agent_client import BackendAgentClient
from app.services.candidate_scorer_service import CandidateScorerService
from app.services.interview_service import InterviewService
from app.services.job_matcher_service import JobMatcherService
from app.services.resume_analyzer_service import ResumeAnalyzerService


class DeepAgentTools:
    def __init__(self) -> None:
        self.backend = BackendAgentClient()

    def load_candidate_context(self, user_id: str) -> dict[str, Any]:
        return self.backend.get_candidate_context(user_id)

    def load_recruiter_context(self, user_id: str) -> dict[str, Any]:
        return self.backend.get_recruiter_context(user_id)

    def load_memory(self, user_id: str, role: str) -> list[dict[str, Any]]:
        return self.backend.get_memories(user_id, role)

    def load_job(self, job_id: str, *, user_id: str, role: str, company_ids: list[str]) -> dict[str, Any]:
        return self.backend.get_job_detail(job_id, user_id=user_id, role=role, company_ids=company_ids)

    def load_job_applicants(self, job_id: str, recruiter_id: str) -> dict[str, Any]:
        return self.backend.get_job_applicants(job_id, recruiter_id)

    def analyze_resume(self, structured_resume: dict[str, Any], *, target_role: str = "", target_job_description: str = "") -> dict[str, Any]:
        return ResumeAnalyzerService().analyze(
            {
                "structuredResume": structured_resume,
                "targetRole": target_role,
                "targetJobDescription": target_job_description,
            }
        )

    def match_jobs(self, structured_resume: dict[str, Any], jobs: list[dict[str, Any]], *, filters: dict[str, Any] | None = None, limit: int = 10) -> dict[str, Any]:
        return JobMatcherService().match(
            {
                "structuredResume": structured_resume,
                "jobs": jobs,
                "filters": filters or {},
                "limit": limit,
            }
        )

    def score_candidates(self, job: dict[str, Any], applicants: list[dict[str, Any]]) -> dict[str, Any]:
        resumes = []
        applications = []
        for applicant in applicants:
            resume = applicant.get("resumes") if isinstance(applicant, dict) else {}
            candidate_id = applicant.get("candidate_id") or applicant.get("candidateId")
            resume_id = applicant.get("resume_id") or applicant.get("resumeId") or (resume.get("id") if isinstance(resume, dict) else None)
            if isinstance(resume, dict) and not resume_id and (resume.get("structured_data") or resume.get("structuredData")):
                resume_id = f"resume-{candidate_id or applicant.get('id') or len(resumes)}"
            if isinstance(resume, dict) and resume_id:
                resumes.append(
                    {
                        "id": resume_id,
                        "candidate_id": candidate_id,
                        "structured_data": resume.get("structured_data") or resume.get("structuredData") or {},
                    }
                )
            applications.append(
                {
                    "candidate_id": candidate_id,
                    "resume_id": resume_id,
                    "status": applicant.get("status"),
                }
            )
        return CandidateScorerService().score_batch({"job": job, "applications": applications, "resumes": resumes})

    def generate_interview(
        self,
        structured_resume: dict[str, Any],
        job: dict[str, Any],
        focus_areas: list[str],
        difficulty: str = "medium",
        question_count: int = 8,
    ) -> dict[str, Any]:
        return InterviewService().generate(
            {
                "structuredResume": structured_resume,
                "job": job,
                "focusAreas": focus_areas,
                "difficulty": difficulty,
                "questionCount": question_count,
            }
        )

    def save_event(self, event: dict[str, Any], *, user_id: str, role: str) -> None:
        self.backend.save_event({**event, "userId": user_id, "role": role})

    def save_run(
        self,
        *,
        run_id: str,
        thread_id: str | None,
        user_id: str,
        role: str,
        goal: str,
        final_response: dict[str, Any],
        warnings: list[str],
        status: str = "completed",
    ) -> None:
        self.backend.save_run(
            {
                "runId": run_id,
                "threadId": thread_id,
                "userId": user_id,
                "role": role,
                "goal": goal,
                "status": status,
                "finalResponse": final_response,
                "warnings": warnings,
            }
        )

    def save_memory(self, *, user_id: str, role: str, run_id: str, content: dict[str, Any], memory_type: str = "agent_episode", confidence: float = 0.8) -> None:
        self.backend.save_memory(
            {
                "userId": user_id,
                "role": role,
                "runId": run_id,
                "memoryType": memory_type,
                "content": content,
                "confidence": confidence,
            }
        )
