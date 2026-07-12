from __future__ import annotations

from typing import Any
from urllib.parse import urlencode

import httpx

from app.core.config import get_settings


class BackendAgentClient:
    """Scoped backend client used only by deep-agent tools."""

    def __init__(self) -> None:
        self.settings = get_settings()

    def get_candidate_context(self, candidate_id: str) -> dict[str, Any]:
        return self._get(f"/context/candidate/{candidate_id}")

    def get_recruiter_context(self, recruiter_id: str) -> dict[str, Any]:
        return self._get(f"/context/recruiter/{recruiter_id}")

    def get_job_detail(
        self,
        job_id: str,
        *,
        user_id: str,
        role: str,
        company_ids: list[str] | None = None,
    ) -> dict[str, Any]:
        query = urlencode(
            {
                "userId": user_id,
                "role": role,
                "companyIds": ",".join(company_ids or []),
            }
        )
        return self._get(f"/context/jobs/{job_id}?{query}")

    def get_job_applicants(self, job_id: str, recruiter_id: str) -> dict[str, Any]:
        return self._get(f"/context/jobs/{job_id}/applicants?{urlencode({'recruiterId': recruiter_id})}")

    def get_memories(self, user_id: str, role: str) -> list[dict[str, Any]]:
        payload = self._get(f"/memory/{user_id}?{urlencode({'role': role})}")
        return payload if isinstance(payload, list) else []

    def save_event(self, event: dict[str, Any]) -> None:
        self._post("/events", event, raise_for_status=False)

    def save_run(self, run: dict[str, Any]) -> None:
        self._post("/runs", run, raise_for_status=False)

    def save_memory(self, memory: dict[str, Any]) -> None:
        self._post("/memory", memory, raise_for_status=False)

    def _headers(self) -> dict[str, str]:
        key = self.settings.resolved_agent_service_api_key
        if not key:
            raise RuntimeError("AGENT_SERVICE_API_KEY or AI_SERVICE_API_KEY is required for backend agent context tools")
        return {"x-agent-service-key": key, "content-type": "application/json"}

    def _get(self, path: str) -> Any:
        with httpx.Client(timeout=25.0) as client:
            response = client.get(f"{self.settings.normalized_backend_internal_url}{path}", headers=self._headers())
        try:
            response.raise_for_status()
        except httpx.HTTPStatusError as exc:
            raise RuntimeError(f"Backend agent context request failed: {response.status_code} {response.text[:300]}") from exc
        payload = response.json()
        return payload.get("data", payload) if isinstance(payload, dict) else payload

    def _post(self, path: str, body: dict[str, Any], *, raise_for_status: bool = True) -> Any:
        with httpx.Client(timeout=10.0) as client:
            response = client.post(f"{self.settings.normalized_backend_internal_url}{path}", headers=self._headers(), json=body)
        if raise_for_status:
            try:
                response.raise_for_status()
            except httpx.HTTPStatusError as exc:
                raise RuntimeError(f"Backend agent persistence request failed: {response.status_code} {response.text[:300]}") from exc
        try:
            payload = response.json()
        except Exception:
            return {}
        return payload.get("data", payload) if isinstance(payload, dict) else payload
