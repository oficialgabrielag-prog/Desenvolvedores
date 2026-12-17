import torch

from medlink_brain.config import ModelConfig
from medlink_brain.generation import generate_text, generate_tokens, load_checkpoint
from medlink_brain.model import MEDLINKBrain
from medlink_brain.tokenizer import ByteTokenizer


def _small_model():
    config = ModelConfig(
        vocab_size=258,
        context_length=16,
        embedding_dim=16,
        num_layers=1,
        num_heads=2,
        dropout=0.0,
    )
    return MEDLINKBrain(config).eval()


def test_greedy_generation_is_deterministic_and_respects_length():
    model = _small_model()
    prompt = torch.tensor([[257, 65, 66]])
    first = generate_tokens(model, prompt, max_new_tokens=4, greedy=True)
    second = generate_tokens(model, prompt, max_new_tokens=4, greedy=True)
    assert first.shape == (1, 7)
    assert torch.equal(first, second)


def test_generation_rejects_invalid_parameters():
    model = _small_model()
    prompt = torch.tensor([[257, 65]])
    try:
        generate_tokens(model, prompt, temperature=0)
    except ValueError as exc:
        assert "temperature" in str(exc)
    else:
        raise AssertionError("zero temperature must be rejected")


def test_checkpoint_round_trip_and_text_generation(tmp_path):
    model = _small_model()
    checkpoint_path = tmp_path / "checkpoint.pt"
    torch.save(
        {
            "model_state_dict": model.state_dict(),
            "model_config": model.config.to_dict(),
            "research_only": True,
            "clinical_validation": "not_performed",
        },
        checkpoint_path,
    )
    loaded, tokenizer, metadata = load_checkpoint(checkpoint_path)
    assert metadata["research_only"] is True
    output = generate_text(loaded, tokenizer, "MEDLINK", max_new_tokens=2, greedy=True)
    assert output.startswith("MEDLINK")
