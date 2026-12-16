"""Frozen pretrained BERT encoder with attention-mask mean pooling.

BERT is never trained here: every parameter has ``requires_grad=False``, the
model is in eval mode and forward passes run under ``torch.inference_mode``.
The same ``BertEncoder.encode`` is used for training, evaluation and inference
so preprocessing and pooling are identical everywhere.
"""

from __future__ import annotations

import hashlib
from pathlib import Path

import numpy as np
import torch
from transformers import AutoModel, AutoTokenizer

from . import config


class BertEncoder:
    def __init__(
        self,
        model_name: str = config.BERT_MODEL_NAME,
        max_length: int = config.MAX_LENGTH,
        device: str = "cpu",
    ) -> None:
        self.model_name = model_name
        self.max_length = max_length
        self.device = torch.device(device)
        self.tokenizer = AutoTokenizer.from_pretrained(model_name)
        self.model = AutoModel.from_pretrained(model_name).to(self.device)
        self.model.eval()
        for param in self.model.parameters():
            param.requires_grad_(False)

    @property
    def dimension(self) -> int:
        return int(self.model.config.hidden_size)

    def is_frozen(self) -> bool:
        return (not self.model.training) and not any(
            p.requires_grad for p in self.model.parameters()
        )

    def encode(self, texts: list[str], batch_size: int = 32) -> np.ndarray:
        """Return an (n, hidden_size) float32 array of mean-pooled embeddings."""
        if isinstance(texts, str):
            raise TypeError("encode expects a list of strings")
        if not texts:
            return np.zeros((0, self.dimension), dtype=np.float32)
        chunks = []
        for start in range(0, len(texts), batch_size):
            batch = [str(t) for t in texts[start:start + batch_size]]
            inputs = self.tokenizer(
                batch,
                return_tensors="pt",
                truncation=True,
                padding=True,
                max_length=self.max_length,
            ).to(self.device)
            with torch.inference_mode():
                hidden = self.model(**inputs).last_hidden_state
            mask = inputs["attention_mask"].unsqueeze(-1).to(hidden.dtype)
            pooled = (hidden * mask).sum(dim=1) / mask.sum(dim=1).clamp(min=1)
            chunks.append(pooled.cpu().numpy().astype(np.float32))
        return np.vstack(chunks)


def _cache_key(model_name: str, max_length: int, texts: list[str]) -> str:
    h = hashlib.sha256()
    h.update(f"{model_name}|{max_length}|{config.POOLING}".encode())
    for t in texts:
        h.update(b"\x00" + t.encode("utf-8"))
    return h.hexdigest()[:24]


def encode_cached(
    encoder: BertEncoder,
    texts: list[str],
    cache_dir: Path = config.EMBEDDING_CACHE_DIR,
) -> np.ndarray:
    """Encode texts, re-using a cached .npy keyed on model + exact texts."""
    cache_dir.mkdir(parents=True, exist_ok=True)
    path = cache_dir / f"{_cache_key(encoder.model_name, encoder.max_length, texts)}.npy"
    if path.exists():
        cached = np.load(path)
        if cached.shape == (len(texts), encoder.dimension):
            return cached
    vectors = encoder.encode(texts)
    np.save(path, vectors)
    return vectors
