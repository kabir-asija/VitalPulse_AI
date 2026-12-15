"""AI Health Assistant chat routes powered by Groq."""

from __future__ import annotations

from fastapi import APIRouter, Depends, Request, status
from sqlalchemy import asc, delete, select
from sqlalchemy.orm import Session

from app.api.deps import get_current_user
from app.core.config import get_settings
from app.core.rate_limit import limiter
from app.core.safety import WELLNESS_DISCLAIMER
from app.database.session import get_db
from app.models.entities import ChatMessage, User, UserProfile
from app.schemas.ai import (
    AssistantChatRequest,
    AssistantChatResponse,
    ChatMessageResponse,
)
from app.services.groq_service import chat_with_groq_assistant

router = APIRouter(prefix="/assistant", tags=["AI Health Assistant"])


def _ai_limit() -> str:
    return get_settings().rate_limit_ai


@router.get("/history", response_model=list[ChatMessageResponse])
def get_chat_history(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> list[ChatMessageResponse]:
    rows = db.scalars(
        select(ChatMessage)
        .where(ChatMessage.user_id == current_user.id)
        .order_by(asc(ChatMessage.created_at))
        .limit(100)
    ).all()
    return [ChatMessageResponse.model_validate(row) for row in rows]


@router.post("/chat", response_model=AssistantChatResponse)
@limiter.limit(_ai_limit)
def send_chat_message(
    request: Request,
    payload: AssistantChatRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> AssistantChatResponse:
    profile = db.scalar(select(UserProfile).where(UserProfile.user_id == current_user.id))
    if not profile:
        profile = UserProfile(user_id=current_user.id)
        db.add(profile)
        db.commit()
        db.refresh(profile)

    history = db.scalars(
        select(ChatMessage)
        .where(ChatMessage.user_id == current_user.id)
        .order_by(asc(ChatMessage.created_at))
    ).all()

    reply_text, safety_flagged = chat_with_groq_assistant(
        profile=profile,
        history=history,
        user_message=payload.message,
        include_profile_context=payload.include_profile_context,
    )

    user_msg = ChatMessage(
        user_id=current_user.id,
        role="user",
        content=payload.message,
        safety_flagged=safety_flagged,
    )
    assistant_msg = ChatMessage(
        user_id=current_user.id,
        role="assistant",
        content=reply_text,
        safety_flagged=safety_flagged,
    )
    db.add_all([user_msg, assistant_msg])
    db.commit()
    db.refresh(user_msg)
    db.refresh(assistant_msg)

    return AssistantChatResponse(
        user_message=ChatMessageResponse.model_validate(user_msg),
        assistant_message=ChatMessageResponse.model_validate(assistant_msg),
        disclaimer=WELLNESS_DISCLAIMER,
    )


@router.delete("/history", status_code=status.HTTP_204_NO_CONTENT)
def clear_chat_history(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> None:
    db.execute(delete(ChatMessage).where(ChatMessage.user_id == current_user.id))
    db.commit()
