"""Phase 5 tests: prediction pipeline."""

from __future__ import annotations

import pytest

import config
from predict import WebsiteClassifier, build_text, extract_domain

# ------------------------------------------------------------ pure helpers
@pytest.mark.parametrize("title, desc, expected", [
    ("Calculus  notes ", None, "Calculus notes"),
    (None, "only description", "only description"),
    ("Same", "same", "Same"),
    ("Title", "Desc", "Title - Desc"),
    (None, None, ""),
    ("   ", "\n\t", ""),
])
def test_build_text(title, desc, expected):
    assert build_text(title, desc) == expected


def test_build_text_truncates():
    assert len(build_text("x" * 5000, "y" * 5000)) <= 300 + 3 + 500


@pytest.mark.parametrize("url, expected", [
    ("https://www.Example.com/path?q=secret", "example.com"),
    ("example.org/page", "example.org"),
    ("http://localhost:8000/x", "localhost"),
    ("", None), (None, None), ("http://", None), ("http://[bad", None),
])
def test_extract_domain(url, expected):
    assert extract_domain(url) == expected


def test_missing_model_dir_raises(tmp_path):
    with pytest.raises(FileNotFoundError):
        WebsiteClassifier(model_dir=tmp_path)


# ------------------------------------------------------------ model-backed
@pytest.fixture(scope="module")
def clf():
    return WebsiteClassifier()


@pytest.mark.slow
@pytest.mark.parametrize("text, label", [
    ("Python programming tutorial explaining variables and loops", "educational"),
    ("Linear algebra lecture notes on eigenvalues", "educational"),
    ("Funny cat videos compilation", "entertainment"),
    ("Online Pomodoro timer for focused study sessions", "focus_support"),
    ("Student task planner with daily study goals", "focus_support"),
    ("404 Not Found", "uncertain"),
])
def test_known_cases(clf, text, label):
    assert clf.predict_text(text).model_category == label


@pytest.mark.slow
def test_structured_output(clf):
    p = clf.predict(title="Organic chemistry lecture", description="", url="https://www.uni.edu/x?id=1")
    d = p.to_dict()
    assert set(d) == {"category", "model_category", "confidence", "low_confidence",
                      "reason", "domain", "probabilities"}
    assert d["domain"] == "uni.edu"
    assert set(d["probabilities"]) == set(config.LABELS)
    assert abs(sum(d["probabilities"].values()) - 1) < 1e-3
    assert d["category"] in config.LABELS


@pytest.mark.slow
def test_empty_metadata_returns_uncertain_without_model(clf):
    p = clf.predict(title="", description=None, url="https://example.com")
    assert p.category == "uncertain" and p.reason == "no_metadata" and p.model_category is None


@pytest.mark.slow
def test_low_confidence_falls_back_to_uncertain(clf, monkeypatch):
    monkeypatch.setattr(clf, "threshold", 0.999)
    p = clf.predict_text("Pomodoro study timer")
    assert p.low_confidence and p.category == "uncertain" and p.model_category == "focus_support"


@pytest.mark.slow
def test_batch_matches_single(clf):
    items = [{"title": "Calculus lecture"}, {"title": ""}, {"title": "Movie trailer"}]
    batch = clf.predict_many(items)
    singles = [clf.predict(**i) for i in items]
    assert [b.category for b in batch] == [s.category for s in singles]
    assert batch[1].reason == "no_metadata"
    for b, s in zip(batch, singles):
        assert b.confidence == pytest.approx(s.confidence, abs=1e-3)


@pytest.mark.slow
def test_odd_inputs_do_not_crash(clf):
    for text in ["🙂🙂🙂", "a", "x" * 10000, "<script>alert(1)</script>", "1234567890"]:
        assert clf.predict_text(text).category in config.LABELS
