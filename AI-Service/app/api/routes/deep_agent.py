from fastapi import APIRouter, Depends, HTTPException, status

from app.core.security import require_api_key
from app.deep_agents import HireOSDeepAgent
from app.deep_agents.schemas import DeepAgentChatRequest, DeepAgentChatResponse

router = APIRouter(dependencies=[Depends(require_api_key)])


@router.post("/chat", response_model=DeepAgentChatResponse)
async def deep_agent_chat(payload: DeepAgentChatRequest) -> DeepAgentChatResponse:
    try:
        return HireOSDeepAgent().run(payload)
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc
    except RuntimeError as exc:
        raise HTTPException(status_code=status.HTTP_500_INTERNAL_SERVER_ERROR, detail=str(exc)) from exc
