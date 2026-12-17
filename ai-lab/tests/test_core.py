import torch

from medlink_brain.config import ModelConfig
from medlink_brain.model import MEDLINKBrain
from medlink_brain.tokenizer import BOS_ID, ByteTokenizer


def test_byte_tokenizer_round_trip():
    tokenizer = ByteTokenizer()
    text = "MEDLINK Angola — saúde"
    tokens = tokenizer.encode(text)
    assert tokens[0] == BOS_ID
    assert tokenizer.decode(tokens) == text


def test_model_forward_and_loss():
    config = ModelConfig(
        vocab_size=258, context_length=16, embedding_dim=32,
        num_layers=2, num_heads=4, dropout=0.0
    )
    model = MEDLINKBrain(config)
    x = torch.randint(0, config.vocab_size, (2, 12))
    logits, loss = model(x, x)
    assert logits.shape == (2, 12, config.vocab_size)
    assert loss is not None and torch.isfinite(loss)


def test_causal_mask_blocks_future_tokens():
    config = ModelConfig(
        vocab_size=258, context_length=16, embedding_dim=32,
        num_layers=1, num_heads=4, dropout=0.0
    )
    model = MEDLINKBrain(config).eval()
    x1 = torch.tensor([[1, 2, 3, 4]])
    x2 = torch.tensor([[1, 2, 99, 4]])
    with torch.no_grad():
        logits1, _ = model(x1)
        logits2, _ = model(x2)
    assert torch.allclose(logits1[:, :2], logits2[:, :2], atol=1e-6)
