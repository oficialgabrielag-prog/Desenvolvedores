# MEDLINK Brain API (research only)

This service exposes the existing from-scratch Transformer as a **text continuation** endpoint. It is not an instruction-tuned assistant, a medical chatbot, or a diagnostic system.

## Run locally

From the `ai-lab/` directory:

```bash
pip install -e ".[dev]"
export MEDLINK_CHECKPOINT="$PWD/runs/brain-v0.1/checkpoint.pt"
export MEDLINK_DEVICE=cpu
uvicorn medlink_brain.api:app --host 127.0.0.1 --port 8000
```

The service starts in an offline state if no valid checkpoint is present. It never invents a response when the model is unavailable.

- `GET /health`: reports whether a checkpoint was loaded.
- `POST /complete`: generates a short text continuation only when a checkpoint is loaded.

Example request:

```json
{"prompt":"MEDLINK Angola","max_new_tokens":40}
```

A trained next-byte model may still produce incoherent text. A checkpoint is not proof of medical competence. Do not expose this API to the public or use real patient data until security, privacy, clinical safety, evaluation and regulatory requirements have been addressed.

## Required environment

- `MEDLINK_CHECKPOINT`: path to a checkpoint produced by the approved training pipeline.
- `MEDLINK_DEVICE`: `cpu` by default; use `cuda` only on a machine with a supported CUDA runtime.

No checkpoint is committed to Git. Training must remain blocked until a dataset has documented training rights, no personal/health data, and completed human review.
