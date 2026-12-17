"""Research-only next-byte training; requires a validated dataset manifest."""

import argparse
import hashlib
import json
import platform
from datetime import UTC, datetime
from pathlib import Path

import torch

from .config import ModelConfig
from .data_validation import validate_manifest
from .model import MEDLINKBrain
from .tokenizer import ByteTokenizer


def get_batch(data: torch.Tensor, batch_size: int, context: int, device: torch.device):
    if len(data) <= context + 1:
        raise ValueError("corpus is too small for the configured context length")
    starts = torch.randint(0, len(data) - context - 1, (batch_size,))
    x = torch.stack([data[i : i + context] for i in starts])
    y = torch.stack([data[i + 1 : i + context + 1] for i in starts])
    return x.to(device), y.to(device)


def train_from_manifest(
    manifest_path: str | Path,
    output_dir: str | Path,
    config: ModelConfig,
    steps: int = 1000,
    batch_size: int = 16,
    learning_rate: float = 3e-4,
    seed: int = 42,
    device_name: str = "auto",
) -> Path:
    """Train only from a manifest that passes all provenance and approval gates."""
    if steps <= 0 or batch_size <= 0 or learning_rate <= 0:
        raise ValueError("steps, batch_size and learning_rate must be positive")

    manifest, corpus_path = validate_manifest(manifest_path)
    raw_text = corpus_path.read_text(encoding="utf-8")
    return _train(
        raw_text=raw_text,
        manifest=manifest,
        config=config,
        output_dir=Path(output_dir),
        steps=steps,
        batch_size=batch_size,
        learning_rate=learning_rate,
        seed=seed,
        device_name=device_name,
    )


def _train(
    raw_text: str,
    manifest: dict,
    config: ModelConfig,
    output_dir: Path,
    steps: int,
    batch_size: int,
    learning_rate: float,
    seed: int,
    device_name: str,
) -> Path:
    if not raw_text.strip():
        raise ValueError("corpus is empty")
    config.validate()
    torch.manual_seed(seed)

    if device_name == "auto":
        device = torch.device("cuda" if torch.cuda.is_available() else "cpu")
    else:
        device = torch.device(device_name)
    if device.type == "cuda" and not torch.cuda.is_available():
        raise RuntimeError("CUDA was requested but no CUDA device is available")

    tokenizer = ByteTokenizer()
    tokens = torch.tensor(tokenizer.encode(raw_text), dtype=torch.long)
    split = int(len(tokens) * 0.9)
    if split <= config.context_length + 1 or len(tokens) - split <= config.context_length + 1:
        raise ValueError(
            "corpus is too small; provide enough approved text for train and validation"
        )

    model = MEDLINKBrain(config).to(device)
    optimizer = torch.optim.AdamW(model.parameters(), lr=learning_rate)
    train_data, val_data = tokens[:split], tokens[split:]
    output_dir.mkdir(parents=True, exist_ok=True)
    final_train_loss = None
    final_validation_loss = None

    for step in range(1, steps + 1):
        model.train()
        x, y = get_batch(train_data, batch_size, config.context_length, device)
        _, loss = model(x, y)
        optimizer.zero_grad(set_to_none=True)
        loss.backward()
        torch.nn.utils.clip_grad_norm_(model.parameters(), 1.0)
        optimizer.step()
        final_train_loss = float(loss.detach().item())

        if step == 1 or step % 100 == 0 or step == steps:
            model.eval()
            with torch.no_grad():
                vx, vy = get_batch(val_data, batch_size, config.context_length, device)
                _, val_loss = model(vx, vy)
            final_validation_loss = float(val_loss.item())
            print(
                json.dumps(
                    {
                        "step": step,
                        "train_loss": round(final_train_loss, 4),
                        "validation_loss": round(final_validation_loss, 4),
                        "device": str(device),
                    }
                ),
                flush=True,
            )

    corpus_bytes = raw_text.encode("utf-8")
    checkpoint = {
        "model_state_dict": model.cpu().state_dict(),
        "model_config": config.to_dict(),
        "tokenizer": "utf8-byte-v1",
        "training": {
            "steps": steps,
            "batch_size": batch_size,
            "learning_rate": learning_rate,
            "seed": seed,
            "device": str(device),
            "python_version": platform.python_version(),
            "torch_version": str(torch.__version__),
            "completed_at": datetime.now(UTC).isoformat(),
            "final_train_loss": final_train_loss,
            "final_validation_loss": final_validation_loss,
        },
        "dataset": {
            "dataset_id": manifest["dataset_id"],
            "source_name": manifest["source_name"],
            "source_url": manifest["source_url"],
            "license_name": manifest["license_name"],
            "license_url": manifest["license_url"],
            "languages": manifest["languages"],
            "sha256": hashlib.sha256(corpus_bytes).hexdigest(),
            "reviewed_by": manifest["reviewed_by"],
            "reviewed_at": manifest["reviewed_at"],
        },
        "research_only": True,
        "clinical_validation": "not_performed",
    }
    checkpoint_path = output_dir / "checkpoint.pt"
    torch.save(checkpoint, checkpoint_path)
    print(f"Saved checkpoint: {checkpoint_path}")
    return checkpoint_path


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--config", required=True)
    parser.add_argument("--manifest", required=True)
    parser.add_argument("--output", required=True)
    parser.add_argument("--steps", type=int, default=1000)
    parser.add_argument("--batch-size", type=int, default=16)
    parser.add_argument("--learning-rate", type=float, default=3e-4)
    parser.add_argument("--seed", type=int, default=42)
    parser.add_argument("--device", choices=("auto", "cpu", "cuda"), default="auto")
    args = parser.parse_args()

    try:
        config = ModelConfig.from_json(args.config)
        train_from_manifest(
            manifest_path=args.manifest,
            output_dir=args.output,
            config=config,
            steps=args.steps,
            batch_size=args.batch_size,
            learning_rate=args.learning_rate,
            seed=args.seed,
            device_name=args.device,
        )
    except (OSError, TypeError, ValueError, RuntimeError) as exc:
        parser.error(str(exc))


if __name__ == "__main__":
    main()
