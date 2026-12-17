"""Checkpoint loading and controlled text generation for research experiments."""

from pathlib import Path

import torch

from .config import ModelConfig
from .model import MEDLINKBrain
from .tokenizer import ByteTokenizer


def load_checkpoint(
    checkpoint_path: str | Path,
    device: str | torch.device = "cpu",
) -> tuple[MEDLINKBrain, ByteTokenizer, dict]:
    """Load a state-dict checkpoint using PyTorch's restricted weights-only loader."""
    target_device = torch.device(device)
    if target_device.type == "cuda" and not torch.cuda.is_available():
        raise RuntimeError("CUDA was requested but no CUDA device is available")
    try:
        checkpoint = torch.load(
            Path(checkpoint_path),
            map_location=target_device,
            weights_only=True,
        )
    except TypeError as exc:
        raise RuntimeError("This PyTorch version must support weights_only=True") from exc

    if not isinstance(checkpoint, dict) or checkpoint.get("research_only") is not True:
        raise ValueError("checkpoint is not a recognised MEDLINK AI research checkpoint")
    config_data = checkpoint.get("model_config")
    state_dict = checkpoint.get("model_state_dict")
    if not isinstance(config_data, dict) or not isinstance(state_dict, dict):
        raise ValueError("checkpoint is missing model configuration or weights")

    config = ModelConfig(**config_data)
    config.validate()
    model = MEDLINKBrain(config).to(target_device)
    model.load_state_dict(state_dict, strict=True)
    model.eval()
    return model, ByteTokenizer(), checkpoint


@torch.inference_mode()
def generate_tokens(
    model: MEDLINKBrain,
    input_ids: torch.Tensor,
    max_new_tokens: int = 100,
    temperature: float = 1.0,
    top_k: int | None = 40,
    greedy: bool = False,
) -> torch.Tensor:
    """Generate tokens with temperature/top-k sampling or deterministic greedy decoding."""
    if max_new_tokens < 0:
        raise ValueError("max_new_tokens cannot be negative")
    if temperature <= 0:
        raise ValueError("temperature must be greater than zero")
    if top_k is not None and top_k <= 0:
        raise ValueError("top_k must be positive or None")
    if input_ids.ndim != 2 or input_ids.shape[1] == 0:
        raise ValueError("input_ids must be a non-empty [batch, sequence] tensor")
    if torch.any(input_ids < 0) or torch.any(input_ids >= model.config.vocab_size):
        raise ValueError("input_ids contains token IDs outside the model vocabulary")

    model.eval()
    generated = input_ids
    for _ in range(max_new_tokens):
        context = generated[:, -model.config.context_length :]
        logits, _ = model(context)
        logits = logits[:, -1, :]
        if greedy:
            next_token = torch.argmax(logits, dim=-1, keepdim=True)
        else:
            logits = logits / temperature
            if top_k is not None and top_k < logits.size(-1):
                threshold = torch.topk(logits, top_k, dim=-1).values[:, -1, None]
                logits = logits.masked_fill(logits < threshold, float("-inf"))
            probabilities = torch.softmax(logits, dim=-1)
            next_token = torch.multinomial(probabilities, num_samples=1)
        generated = torch.cat((generated, next_token), dim=1)
    return generated


def generate_text(
    model: MEDLINKBrain,
    tokenizer: ByteTokenizer,
    prompt: str,
    **generation_options,
) -> str:
    """Generate a UTF-8 continuation from a user-supplied prompt."""
    if not prompt:
        raise ValueError("prompt must not be empty")
    device = next(model.parameters()).device
    input_ids = torch.tensor([tokenizer.encode(prompt)], dtype=torch.long, device=device)
    output = generate_tokens(model, input_ids, **generation_options)
    return tokenizer.decode(output[0].tolist())
