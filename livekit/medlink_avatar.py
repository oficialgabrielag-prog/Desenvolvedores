"""MEDLINK Brain avatar integration for LiveKit Agents.

This module is intentionally isolated: import and call start_medlink_avatar()
from the existing MEDLINK Brain AgentSession without replacing its STT, LLM,
TTS, tools, prompts, or business logic.

Required environment variable:
    LEMONSLICE_API_KEY

Install in the Python agent environment:
    uv add "livekit-agents[lemonslice]~=1.8"

The avatar image is the existing public MEDLINK Supabase asset.
"""

from __future__ import annotations

import logging
import os
from typing import Any

from livekit import rtc
from livekit.agents import AgentSession
from livekit.plugins import lemonslice

logger = logging.getLogger("medlink.avatar")

MEDLINK_AVATAR_IMAGE_URL = (
    "https://eurzkmedgpulncxemqil.supabase.co/storage/v1/object/public/"
    "medlink-assistant/file_0000000033c88246ab465b5a7b8aafed.png"
)

MEDLINK_AVATAR_PROMPT = (
    "You are a warm, natural, human-looking MEDLINK health assistant. "
    "Maintain the same identity and appearance throughout the conversation. "
    "Speak with expressive, natural facial expressions and accurate lip-sync. "
    "Use gentle head movements, natural blinking, friendly smiles, and "
    "subtle hand and upper-body gestures while speaking. When listening, "
    "remain attentive with relaxed, lifelike idle movement. Avoid robotic, "
    "mechanical, exaggerated, or abrupt movements. Keep gestures appropriate "
    "for a calm and professional healthcare conversation."
)

MEDLINK_AVATAR_IDLE_PROMPT = (
    "Remain present and attentive with subtle natural breathing, blinking, "
    "small head movements, and a calm friendly expression. Do not speak "
    "or make large gestures while the assistant is listening."
)


async def start_medlink_avatar(
    session: AgentSession,
    room: rtc.Room,
) -> Any:
    """Start the separate lip-synced avatar participant for an existing session.

    Call this immediately before the existing session.start(...). The avatar
    worker joins as a separate agent participant and publishes synchronized
    audio/video on behalf of the voice agent. Keep the existing AgentSession
    configuration and session.start call unchanged.
    """
    api_key = os.getenv("LEMONSLICE_API_KEY")
    if not api_key:
        raise RuntimeError(
            "LEMONSLICE_API_KEY is missing; configure it in the Python "
            "MEDLINK Brain runtime secrets before enabling the avatar."
        )

    avatar = lemonslice.AvatarSession(
        agent_image_url=MEDLINK_AVATAR_IMAGE_URL,
        agent_prompt=MEDLINK_AVATAR_PROMPT,
        agent_idle_prompt=MEDLINK_AVATAR_IDLE_PROMPT,
        api_key=api_key,
        idle_timeout=-1,
    )

    try:
        await avatar.start(session, room=room)
        wait_for_join = getattr(avatar, "wait_for_join", None)
        if callable(wait_for_join):
            await wait_for_join()
    except Exception:
        logger.exception("MEDLINK avatar failed to start")
        raise

    logger.info("MEDLINK avatar worker started and joined the LiveKit room")
    return avatar
