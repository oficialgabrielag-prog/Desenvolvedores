from dataclasses import asdict, dataclass
import json
from pathlib import Path


@dataclass(frozen=True)
class ModelConfig:
    vocab_size: int = 258
    context_length: int = 256
    embedding_dim: int = 256
    num_layers: int = 6
    num_heads: int = 8
    dropout: float = 0.1

    def validate(self) -> None:
        if self.vocab_size < 258:
            raise ValueError("vocab_size must include 256 byte tokens and 2 special tokens")
        if self.context_length < 8:
            raise ValueError("context_length must be at least 8")
        if self.embedding_dim <= 0 or self.num_layers <= 0 or self.num_heads <= 0:
            raise ValueError("model dimensions must be positive")
        if self.embedding_dim % self.num_heads:
            raise ValueError("embedding_dim must be divisible by num_heads")
        if not 0.0 <= self.dropout < 1.0:
            raise ValueError("dropout must be in [0, 1)")

    @classmethod
    def from_json(cls, path: str | Path) -> "ModelConfig":
        values = json.loads(Path(path).read_text(encoding="utf-8"))
        config = cls(**values)
        config.validate()
        return config

    def to_dict(self) -> dict:
        return asdict(self)
