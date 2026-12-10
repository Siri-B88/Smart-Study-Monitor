"""Phase 6 tests: FastAPI endpoints."""

from __future__ import annotations

import pytest
from fastapi.testclient import TestClient

import server
from activity_store import ActivityStore
from predict import Prediction, build_text, extract_domain


class FakeClassifier:
    """Deterministic stand-in so endpoint tests do not need BERT."""
    metadata = {"model_name": "fake", "labels": ["educational", "entertainment", "focus_support", "uncertain"],
                "trained_at": "now"}
    threshold = 0.4

    def __init__(self):
        self.calls = 0

    def predict_many(self, items):
        self.calls += 1
        out = []
        for item in items:
            text = build_text(item.get("title"), item.get("description"))
            if not text:
                out.append(Prediction("uncertain", None, 0.0, True, "no_metadata",
                                      extract_domain(item.get("url")), {}))
                continue
            label = "educational" if "lecture" in text.lower() else "entertainment"
            probs = {l: 0.1 for l in self.metadata["labels"]}
            probs[label] = 0.7
            out.append(Prediction(label, label, 0.7, False, "model", extract_domain(item.get("url")), probs))
        return out


@pytest.fixture
def fake():
    return FakeClassifier()


@pytest.fixture
def client(fake):
    app = server.create_app(classifier_factory=lambda: fake, store=ActivityStore(":memory:"))
    with TestClient(app) as c:
        yield c


def test_health(client):
    body = client.get("/health").json()
    assert body["status"] == "ok" and body["model_loaded"] and body["labels"]


def test_health_degraded_when_model_fails():
    def broken():
        raise FileNotFoundError("no model")
    app = server.create_app(classifier_factory=broken, store=ActivityStore(":memory:"))
    with TestClient(app) as c:
        assert c.get("/health").json()["status"] == "degraded"
        r = c.post("/classify", json={"title": "x"})
        assert r.status_code == 503 and "no model" in r.json()["detail"]


def test_classify(client):
    r = client.post("/classify", json={"title": "Physics lecture", "url": "https://www.mit.edu/a?b=c"})
    assert r.status_code == 200
    body = r.json()
    assert body["category"] == "educational" and body["domain"] == "mit.edu"
    assert set(body) == {"category", "model_category", "confidence", "low_confidence",
                         "reason", "domain", "probabilities"}


def test_classify_empty_metadata(client):
    body = client.post("/classify", json={}).json()
    assert body["category"] == "uncertain" and body["reason"] == "no_metadata"


@pytest.mark.parametrize("payload", [
    {"title": "x" * 1001},
    {"description": "x" * 5001},
    {"url": "http://" + "x" * 2050},
    {"title": 123},
])
def test_classify_rejects_invalid(client, payload):
    assert client.post("/classify", json=payload).status_code == 422


def test_cache_avoids_recomputation_and_keeps_domain(client, fake):
    client.post("/classify", json={"title": "Movie trailer", "url": "a.com"})
    r = client.post("/classify", json={"title": "Movie trailer", "url": "b.com"})
    assert fake.calls == 1 and r.json()["domain"] == "b.com"


def test_batch(client):
    r = client.post("/classify/batch", json={"items": [{"title": "Math lecture"}, {"title": ""}]})
    assert [p["category"] for p in r.json()] == ["educational", "uncertain"]
    assert client.post("/classify/batch", json={"items": []}).status_code == 422
    too_many = {"items": [{"title": "a"}] * (server.MAX_BATCH + 1)}
    assert client.post("/classify/batch", json=too_many).status_code == 422


def _rec(**kw):
    base = {"session_id": "s1", "domain": "youtube.com", "category": "entertainment",
            "seconds": 30, "started_at": "2026-11-29T10:00:00Z", "ended_at": "2026-11-29T10:00:30Z"}
    base.update(kw)
    return base


def test_activity_roundtrip(client):
    # Each segment has its own start time and a duration matching its timestamps.
    recs = [_rec(),
            _rec(seconds=15, started_at="2026-11-29T10:01:00Z", ended_at="2026-11-29T10:01:15Z"),
            _rec(domain="Docs.Python.org", category="educational", seconds=60,
                 started_at="2026-11-29T10:02:00Z", ended_at="2026-11-29T10:03:00Z"),
            _rec(session_id="s2", seconds=5, ended_at="2026-11-29T10:00:05Z")]
    assert client.post("/activity", json={"records": recs}).json() == {"stored": 4, "received": 4, "duplicates": 0}
    s = client.get("/activity/summary", params={"session_id": "s1"}).json()
    assert s["total_seconds"] == 105 and s["by_category"] == {"educational": 60, "entertainment": 45}
    assert {"domain": "docs.python.org", "category": "educational", "seconds": 60} in s["by_domain"]
    assert client.get("/activity/summary").json()["total_seconds"] == 110
    assert {x["session_id"] for x in client.get("/activity/sessions").json()} == {"s1", "s2"}
    assert client.delete("/activity/s2").json() == {"deleted": 1}


@pytest.mark.parametrize("bad", [
    {"domain": "https://youtube.com/watch"},
    {"domain": "a b.com"},
    {"category": "social"},
    {"seconds": 0},
    {"seconds": 100000},
    {"session_id": "../etc"},
    # timestamps and durations
    {"started_at": "not-a-date"},
    {"ended_at": "2026-13-45T10:00:30Z"},
    {"started_at": "2026-11-29T10:00:00", "ended_at": "2026-11-29T10:00:30"},   # no timezone
    {"ended_at": "2026-11-29T10:00:30"},                                        # one side missing tz
    {"started_at": "2026-11-29T10:00:30Z", "ended_at": "2026-11-29T10:00:00Z"},  # reversed
    {"ended_at": "2026-11-29T10:00:00Z"},                                        # zero-length interval
    {"seconds": 500},                                                            # 500s claimed for a 30s interval
    {"seconds": 32.5},                                                           # just outside the 2s tolerance
])
def test_activity_validation(client, bad):
    assert client.post("/activity", json={"records": [_rec(**bad)]}).status_code == 422


def _store_client(store):
    return TestClient(server.create_app(classifier_factory=FakeClassifier, store=store))


def test_activity_accepts_small_rounding_and_normalises_to_utc():
    store = ActivityStore(":memory:")
    with _store_client(store) as c:
        ist = _rec(started_at="2026-11-29T15:30:00+05:30", ended_at="2026-11-29T15:30:31.5+05:30", seconds=30)
        assert c.post("/activity", json={"records": [ist]}).json()["stored"] == 1
    (row,) = store.records("s1")
    assert row["started_at"] == "2026-11-29T10:00:00.000Z"
    assert row["ended_at"] == "2026-11-29T10:00:31.500Z"


def test_extension_timestamps_are_stored_unchanged():
    store = ActivityStore(":memory:")
    with _store_client(store) as c:
        r = _rec(started_at="2026-12-09T16:01:54.913Z", ended_at="2026-12-09T16:02:24.913Z")
        c.post("/activity", json={"records": [r]})
    assert store.records("s1")[0]["started_at"] == "2026-12-09T16:01:54.913Z"


def _batch():
    return [_rec(),
            _rec(seconds=60, started_at="2026-11-29T10:00:30Z", ended_at="2026-11-29T10:01:30Z"),
            _rec(domain="docs.python.org", category="educational", seconds=20.5,
                 started_at="2026-11-29T10:01:30Z", ended_at="2026-11-29T10:01:50.5Z")]


def test_same_batch_sent_twice_does_not_double_totals(client):
    first = client.post("/activity", json={"records": _batch()}).json()
    assert first == {"stored": 3, "received": 3, "duplicates": 0}
    totals = client.get("/activity/summary").json()
    sessions = client.get("/activity/sessions").json()
    second = client.post("/activity", json={"records": _batch()}).json()   # lost-ack retry
    assert second == {"stored": 0, "received": 3, "duplicates": 3}
    assert client.get("/activity/summary").json() == totals
    assert client.get("/activity/sessions").json() == sessions
    assert totals["total_seconds"] == 110.5


def test_retry_with_new_records_stores_only_the_new_ones(client):
    client.post("/activity", json={"records": _batch()[:2]})
    r = client.post("/activity", json={"records": _batch()}).json()
    assert r == {"stored": 1, "received": 3, "duplicates": 2}
    assert client.get("/activity/summary").json()["total_seconds"] == 110.5


def test_duplicate_inside_one_batch_and_equivalent_timezone(client):
    same_instant = _rec(started_at="2026-11-29T15:30:00+05:30", ended_at="2026-11-29T15:30:30+05:30")
    r = client.post("/activity", json={"records": [_rec(), _rec(), same_instant]}).json()
    assert r == {"stored": 1, "received": 3, "duplicates": 2}
    assert client.get("/activity/summary").json()["total_seconds"] == 30


def test_same_start_in_other_session_or_domain_is_not_a_duplicate(client):
    r = client.post("/activity", json={"records": [_rec(), _rec(session_id="s2"), _rec(domain="a.com")]}).json()
    assert r["stored"] == 3


def _old_schema_db(path, rows):
    """Create a database exactly as the previous version did (no unique index)."""
    import sqlite3
    import activity_store
    conn = sqlite3.connect(path)
    conn.executescript(activity_store.SCHEMA)
    conn.executemany("INSERT INTO activity (session_id, domain, category, seconds, started_at, ended_at, "
                     "received_at) VALUES (?, ?, ?, ?, ?, ?, 'x')", rows)
    conn.commit()
    conn.close()


def test_existing_database_gains_index_without_changing_rows(tmp_path):
    db = tmp_path / "old.db"
    rows = [("s1", "a.com", "educational", 30.0, "2026-11-29T10:00:00Z", "2026-11-29T10:00:30Z"),
            ("s1", "a.com", "educational", 10.0, "2026-11-29T10:00:30.000Z", "2026-11-29T10:00:40.000Z")]
    _old_schema_db(db, rows)
    store = ActivityStore(db)
    assert store.unique_index
    assert store.summary()["total_seconds"] == 40 and len(store.records("s1")) == 2
    assert store.add([dict(zip(("session_id", "domain", "category", "seconds", "started_at", "ended_at"),
                               rows[1]))]) == 0
    store.close()


def test_existing_duplicates_are_kept_and_store_still_opens(tmp_path):
    db = tmp_path / "dups.db"
    row = ("s1", "a.com", "educational", 30.0, "2026-11-29T10:00:00Z", "2026-11-29T10:00:30Z")
    _old_schema_db(db, [row, row])
    store = ActivityStore(db)
    assert store.unique_index is False
    assert len(store.records("s1")) == 2, "historical rows are never deleted"
    rec = dict(zip(("session_id", "domain", "category", "seconds", "started_at", "ended_at"), row))
    assert store.add([rec]) == 0, "still de-duplicates without the index"
    assert store.add([{**rec, "started_at": "2026-11-29T10:01:00Z"}]) == 1
    store.close()


def test_activity_does_not_accept_titles(client):
    r = client.post("/activity", json={"records": [_rec(title="secret page")]})
    assert r.status_code == 200
    assert "secret" not in str(client.get("/activity/summary").json())


def test_cors_allows_extension_origin_only(client):
    ok = client.options("/classify", headers={
        "Origin": "chrome-extension://abcdefghijklmnopabcdefghijklmnop",
        "Access-Control-Request-Method": "POST"})
    assert ok.headers.get("access-control-allow-origin", "").startswith("chrome-extension://")
    bad = client.options("/classify", headers={
        "Origin": "https://evil.example", "Access-Control-Request-Method": "POST"})
    assert "access-control-allow-origin" not in bad.headers


@pytest.mark.slow
def test_real_model_end_to_end():
    app = server.create_app(store=ActivityStore(":memory:"))
    with TestClient(app) as c:
        assert c.get("/health").json()["model_loaded"]
        body = c.post("/classify", json={"title": "Online Pomodoro timer for focused study sessions"}).json()
        assert body["model_category"] == "focus_support"
