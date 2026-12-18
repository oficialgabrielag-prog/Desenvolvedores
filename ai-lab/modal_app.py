"""Modal deployment entrypoint for the MEDLINK Brain research API.

CPU-only and scale-to-zero by default. The API remains offline until an approved
checkpoint is uploaded to the mounted Volume.
"""
import sys

import modal

MODEL_DIR = "/models"
CHECKPOINT_PATH = f"{MODEL_DIR}/checkpoint.pt"

image = (
    modal.Image.debian_slim(python_version="3.11")
    .uv_pip_install(
        "torch>=2.3",
        index_url="https://download.pytorch.org/whl/cpu",
    )
    .uv_pip_install(
        "fastapi>=0.115,<1",
        "pydantic>=2.8,<3",
    )
    .add_local_dir("ai-lab/medlink_brain", remote_path="/root/medlink_brain")
)

app = modal.App("medlink-brain")

checkpoint_volume = modal.Volume.from_name(
    "medlink-brain-checkpoints",
    create_if_missing=True,
)

api_secret = modal.Secret.from_name(
    "medlink-brain-api",
    required_keys=["MEDLINK_API_TOKEN"],
)


@app.function(
    image=image,
    secrets=[api_secret],
    volumes={MODEL_DIR: checkpoint_volume},
    cpu=1,
    memory=2048,
    scaledown_window=60,
    startup_timeout=300,
)
@modal.asgi_app()
def medlink_brain_api():
    """Serve the existing FastAPI app; no model is fabricated if checkpoint is absent."""
    sys.path.insert(0, "/root")
    import os

    os.environ["MEDLINK_CHECKPOINT"] = CHECKPOINT_PATH
    os.environ["MEDLINK_DEVICE"] = "cpu"

    from medlink_brain.api import app as api

    return api
