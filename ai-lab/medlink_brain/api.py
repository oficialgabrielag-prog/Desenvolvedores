"""Local inference API for the MEDLINK Brain research checkpoint.

This is a text-continuation endpoint, not a clinical chatbot.
"""
import hmac
import os
from contextlib import asynccontextmanager
from pathlib import Path
from typing import Any

import torch
from fastapi import Depends, FastAPI, HTTPException, Request
from pydantic import BaseModel, Field

from .generation import generate_text, load_checkpoint

_engine: tuple[Any, Any] | None = None
_load_error: str | None = None


def require_api_token(request: Request) -> None:
    """Require a server-side bearer token; fail closed if it is not configured."""
    expected = os.getenv("MEDLINK_API_TOKEN", "").strip()
    if not expected:
        raise HTTPException(status_code=503, detail="MEDLINK_API_TOKEN is not configured")

    authorization = request.headers.get("Authorization", "")
    scheme, separator, supplied = authorization.partition(" ")
    if not separator or scheme.lower() != "bearer" or not hmac.compare_digest(supplied, expected):
        raise HTTPException(status_code=401, detail="A valid MEDLINK API token is required")


@asynccontextmanager
async def lifespan(_app: FastAPI):
    global _engine, _load_error
    checkpoint_value = os.getenv("MEDLINK_CHECKPOINT", "").strip()
    if not checkpoint_value:
        _load_error = "MEDLINK_CHECKPOINT is not configured"
    else:
        checkpoint_path = Path(checkpoint_value)
        if not checkpoint_path.is_file():
            _load_error = "Configured checkpoint file does not exist"
        else:
            try:
                device = os.getenv("MEDLINK_DEVICE", "cpu")
                model, tokenizer, _metadata = load_checkpoint(checkpoint_path, device=device)
                _engine = (model, tokenizer)
                _load_error = None
            except (OSError, RuntimeError, TypeError, ValueError) as exc:
                _load_error = f"Checkpoint could not be loaded: {exc}"
    yield
    _engine = None


app = FastAPI(
    title="MEDLINK Brain Research API",
    version="0.1.0",
    description="Research-only text continuation. Not a medical chatbot or diagnostic system.",
    lifespan=lifespan,
)


class CompletionRequest(BaseModel):
    prompt: str = Field(min_length=1, max_length=1000)
    max_new_tokens: int = Field(default=120, ge=1, le=256)


@app.get("/health", dependencies=[Depends(require_api_token)])
def health() -> dict[str, object]:
    return {
        "service": "medlink-brain-research-api",
        "status": "ready" if _engine is not None else "offline",
        "model_loaded": _engine is not None,
        "checkpoint_configured": bool(os.getenv("MEDLINK_CHECKPOINT", "").strip()),
        "error": _load_error,
        "clinical_validation": False,
    }


@app.post("/complete", dependencies=[Depends(require_api_token)])
def complete(request: CompletionRequest) -> dict[str, str | bool]:
    if _engine is None:
        raise HTTPException(
            status_code=503,
            detail="MEDLINK Brain is offline: no valid trained checkpoint is loaded.",
        )
    model, tokenizer = _engine
    try:
        with torch.inference_mode():
            full_text = generate_text(
                model,
                tokenizer,
                request.prompt,
                max_new_tokens=request.max_new_tokens,
                temperature=0.8,
                top_k=40,
            )
        continuation = full_text[len(request.prompt) :]
        return {
            "text": continuation,
            "research_only": True,
            "clinical_validation": False,
            "notice": "Text continuation only. Not medical advice or a diagnosis.",
        }
    except (RuntimeError, TypeError, ValueError) as exc:
        raise HTTPException(status_code=500, detail=f"Inference failed: {exc}") from exc
