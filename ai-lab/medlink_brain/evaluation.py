"""Deterministic held-out corpus evaluation for MEDLINK Brain checkpoints."""

import argparse
import hashlib
import json
import math
from pathlib import Path

import torch

from .data_validation import validate_manifest
from .generation import load_checkpoint
from .tokenizer import ByteTokenizer


@torch.inference_mode()
def evaluate_checkpoint(
    checkpoint_path: str | Path,
    manifest_path: str | Path,
    device: str = "cpu",
    batch_size: int = 16,
    max_batches: int = 100,
) -> dict:
    """Evaluate next-byte loss on a deterministic held-out tail of an approved corpus."""
    if batch_size <= 0 or max_batches <= 0:
        raise ValueError("batch_size and max_batches must be positive")

    manifest, corpus_path = validate_manifest(manifest_path)
    corpus_bytes = corpus_path.read_bytes()
    corpus_hash = hashlib.sha256(corpus_bytes).hexdigest()
    model, tokenizer, checkpoint = load_checkpoint(checkpoint_path, device=device)

    dataset_metadata = checkpoint.get("dataset", {})
    if dataset_metadata.get("sha256") != corpus_hash:
        raise ValueError("evaluation corpus SHA-256 does not match checkpoint dataset")
    if dataset_metadata.get("dataset_id") != manifest["dataset_id"]:
        raise ValueError("evaluation dataset_id does not match checkpoint dataset")

    tokens = torch.tensor(tokenizer.encode(corpus_path.read_text(encoding="utf-8")), dtype=torch.long)
    split = int(len(tokens) * 0.9)
    context = model.config.context_length
    validation = tokens[split:]
    if split <= context + 1 or len(validation) <= context + 1:
        raise ValueError("approved corpus is too small for a train/validation evaluation split")

    device_obj = next(model.parameters()).device
    losses = []
    correct = 0
    total = 0
    generator = torch.Generator().manual_seed(20261217)
    for _ in range(max_batches):
        starts = torch.randint(
            0,
            len(validation) - context - 1,
            (batch_size,),
            generator=generator,
        )
        x = torch.stack([validation[int(i) : int(i) + context] for i in starts]).to(device_obj)
        y = torch.stack(
            [validation[int(i) + 1 : int(i) + context + 1] for i in starts]
        ).to(device_obj)
        logits, loss = model(x, y)
        losses.append(float(loss.item()))
        predictions = logits.argmax(dim=-1)
        correct += int((predictions == y).sum().item())
        total += y.numel()

    mean_loss = sum(losses) / len(losses)
    try:
        perplexity = math.exp(mean_loss)
    except OverflowError:
        perplexity = float("inf")

    return {
        "status": "completed",
        "research_only": True,
        "clinical_validation": "not_performed",
        "dataset_id": manifest["dataset_id"],
        "dataset_sha256": corpus_hash,
        "validation_split": "last 10% of tokenised corpus",
        "batches": len(losses),
        "batch_size": batch_size,
        "tokens_evaluated": total,
        "mean_cross_entropy_loss": mean_loss,
        "perplexity": perplexity,
        "next_token_accuracy": correct / total if total else 0.0,
    }


def main() -> None:
    parser = argparse.ArgumentParser(description="Evaluate a MEDLINK Brain research checkpoint")
    parser.add_argument("--checkpoint", required=True)
    parser.add_argument("--manifest", required=True)
    parser.add_argument("--device", choices=("cpu", "cuda"), default="cpu")
    parser.add_argument("--batch-size", type=int, default=16)
    parser.add_argument("--max-batches", type=int, default=100)
    args = parser.parse_args()
    try:
        report = evaluate_checkpoint(
            args.checkpoint,
            args.manifest,
            device=args.device,
            batch_size=args.batch_size,
            max_batches=args.max_batches,
        )
    except (OSError, TypeError, ValueError, RuntimeError) as exc:
        parser.error(str(exc))
    print(json.dumps(report, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
