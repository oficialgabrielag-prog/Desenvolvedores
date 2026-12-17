"""Minimal next-byte training loop for approved plain-text corpora."""

import argparse
import json
from pathlib import Path

import torch

from .config import ModelConfig
from .model import MEDLINKBrain
from .tokenizer import ByteTokenizer


def get_batch(data: torch.Tensor, batch_size: int, context: int, device: torch.device):
    if len(data) <= context + 1:
        raise ValueError("corpus is too small for the configured context length")
    starts = torch.randint(0, len(data) - context - 1, (batch_size,))
    x = torch.stack([data[i : i + context] for i in starts])
    y = torch.stack([data[i + 1 : i + context + 1] for i in starts])
    return x.to(device), y.to(device)


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--config", required=True)
    parser.add_argument("--data", required=True)
    parser.add_argument("--output", required=True)
    parser.add_argument("--steps", type=int, default=1000)
    parser.add_argument("--batch-size", type=int, default=16)
    parser.add_argument("--learning-rate", type=float, default=3e-4)
    parser.add_argument("--seed", type=int, default=42)
    args = parser.parse_args()

    if args.steps <= 0 or args.batch_size <= 0:
        parser.error("--steps and --batch-size must be positive")

    torch.manual_seed(args.seed)
    config = ModelConfig.from_json(args.config)
    tokenizer = ByteTokenizer()
    raw_text = Path(args.data).read_text(encoding="utf-8")
    if not raw_text.strip():
        parser.error("corpus file is empty")
    tokens = torch.tensor(tokenizer.encode(raw_text), dtype=torch.long)
    split = int(len(tokens) * 0.9)
    if split <= config.context_length + 1 or len(tokens) - split <= config.context_length + 1:
        parser.error("corpus is too small; provide enough approved text for train and validation")

    device = torch.device("cuda" if torch.cuda.is_available() else "cpu")
    model = MEDLINKBrain(config).to(device)
    optimizer = torch.optim.AdamW(model.parameters(), lr=args.learning_rate)
    train_data, val_data = tokens[:split], tokens[split:]
    output = Path(args.output)
    output.mkdir(parents=True, exist_ok=True)

    for step in range(1, args.steps + 1):
        model.train()
        x, y = get_batch(train_data, args.batch_size, config.context_length, device)
        _, loss = model(x, y)
        optimizer.zero_grad(set_to_none=True)
        loss.backward()
        torch.nn.utils.clip_grad_norm_(model.parameters(), 1.0)
        optimizer.step()

        if step == 1 or step % 100 == 0 or step == args.steps:
            model.eval()
            with torch.no_grad():
                vx, vy = get_batch(val_data, args.batch_size, config.context_length, device)
                _, val_loss = model(vx, vy)
            print(
                json.dumps(
                    {"step": step, "train_loss": round(loss.item(), 4),
                     "validation_loss": round(val_loss.item(), 4), "device": str(device)}
                ),
                flush=True,
            )

    checkpoint = {
        "model_state_dict": model.cpu().state_dict(),
        "model_config": config.to_dict(),
        "tokenizer": "utf8-byte-v1",
        "training_steps": args.steps,
        "seed": args.seed,
        "research_only": True,
    }
    torch.save(checkpoint, output / "checkpoint.pt")
    print(f"Saved checkpoint: {output / 'checkpoint.pt'}")


if __name__ == "__main__":
    main()
