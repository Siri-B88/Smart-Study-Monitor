"""Phase 3 tests: frozen encoder, consistent pooling, caching, artifacts."""

from __future__ import annotations

import joblib
import numpy as np
import pytest

import config
from embeddings import BertEncoder, encode_cached

pytestmark = pytest.mark.slow


@pytest.fixture(scope="module")
def encoder():
    return BertEncoder()


def test_bert_is_frozen(encoder):
    assert encoder.is_frozen()
    assert encoder.dimension == 768


def test_batched_pooling_matches_single(encoder):
    texts = ["Pomodoro study timer", "A much longer page title about calculus lectures and notes"]
    batched = encoder.encode(texts)
    single = np.vstack([encoder.encode([t]) for t in texts])
    assert batched.shape == (2, 768)
    np.testing.assert_allclose(batched, single, atol=1e-4)


def test_encode_edge_cases(encoder):
    assert encoder.encode([]).shape == (0, 768)
    assert encoder.encode([""]).shape == (1, 768)
    long = encoder.encode(["word " * 1000])  # truncated to max_length
    assert np.isfinite(long).all()
    with pytest.raises(TypeError):
        encoder.encode("not a list")


def test_cache_roundtrip(encoder, tmp_path):
    texts = ["cache test one", "cache test two"]
    first = encode_cached(encoder, texts, tmp_path)
    assert len(list(tmp_path.glob("*.npy"))) == 1
    np.testing.assert_array_equal(first, encode_cached(encoder, texts, tmp_path))


def test_saved_metadata_matches_encoder(encoder):
    meta = joblib.load(config.METADATA_PATH)
    clf = joblib.load(config.CLASSIFIER_PATH)
    assert meta["bert_frozen"] is True
    assert meta["model_name"] == encoder.model_name
    assert meta["pooling"] == config.POOLING and meta["max_length"] == encoder.max_length
    assert meta["labels"] == sorted(config.LABELS) == clf.classes_.tolist()
    assert 0 < meta["confidence_threshold"] < 1
