from typing import Annotated
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Request

from ..models.agent import AgentError, DraftDecision
from ..services.agent import AgentService
from .session import SignedIn

router = APIRouter(prefix="/api")


def agent_for(request: Request) -> AgentService:
    return request.app.state.agent


Agent = Annotated[AgentService, Depends(agent_for)]


def _http(error: AgentError) -> HTTPException:
    status = {
        "NOT_FOUND_OR_FORBIDDEN": 404,
        "VALIDATION_ERROR": 422,
        "STALE_DRAFT": 409,
        "APPROVAL_REQUIRED": 409,
    }.get(error.code, 400)
    return HTTPException(status_code=status, detail=error.detail)


@router.get("/ai/drafts/{draft_id}")
def get_draft(draft_id: UUID, service: Agent, user: SignedIn):
    try:
        return service.read_draft(user, draft_id)
    except AgentError as error:
        raise _http(error) from error


@router.post("/ai/drafts/{draft_id}/decision")
def decide_draft(draft_id: UUID, body: DraftDecision, service: Agent, user: SignedIn):
    try:
        return service.decide_draft(user, draft_id, body.approve)
    except AgentError as error:
        raise _http(error) from error
