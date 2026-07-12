from __future__ import annotations

from uuid import uuid4


def event(
    *,
    run_id: str,
    thread_id: str | None,
    event_type: str,
    node: str,
    label: str,
    status: str,
    summary: str = "",
    metadata: dict | None = None,
) -> dict:
    return {
        "id": str(uuid4()),
        "runId": run_id,
        "threadId": thread_id,
        "type": event_type,
        "node": node,
        "label": label,
        "status": status,
        "summary": summary,
        "metadata": metadata or {},
    }
