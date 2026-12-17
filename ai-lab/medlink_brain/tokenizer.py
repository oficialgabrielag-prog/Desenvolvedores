"""Deterministic UTF-8 byte tokenizer; no learned vocabulary or external model."""

PAD_ID = 256
BOS_ID = 257
VOCAB_SIZE = 258


class ByteTokenizer:
    vocab_size = VOCAB_SIZE

    def encode(self, text: str, add_bos: bool = True) -> list[int]:
        tokens = list(text.encode("utf-8"))
        return ([BOS_ID] + tokens) if add_bos else tokens

    def decode(self, tokens: list[int]) -> str:
        data = bytes(token for token in tokens if 0 <= token <= 255)
        return data.decode("utf-8", errors="replace")
