"""SQLite store for domain-level browsing activity.

Privacy: only the hostname, the predicted category and durations are stored.
Page titles, descriptions, full URLs and page contents are never persisted.
"""

from __future__ import annotations

import sqlite3
import threading
from contextlib import contextmanager
from datetime import datetime, timezone
from pathlib import Path

SCHEMA = """
CREATE TABLE IF NOT EXISTS activity (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    session_id  TEXT    NOT NULL,
    domain      TEXT    NOT NULL,
    category    TEXT    NOT NULL,
    seconds     REAL    NOT NULL CHECK (seconds > 0),
    started_at  TEXT    NOT NULL,
    ended_at    TEXT    NOT NULL,
    received_at TEXT    NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_activity_session ON activity(session_id);
"""


class ActivityStore:
    def __init__(self, path: Path | str) -> None:
        self.path = str(path)
        if self.path != ":memory:":
            Path(self.path).parent.mkdir(parents=True, exist_ok=True)
        self._lock = threading.Lock()
        self._conn = sqlite3.connect(self.path, check_same_thread=False)
        self._conn.row_factory = sqlite3.Row
        with self._conn:
            self._conn.executescript(SCHEMA)

    @contextmanager
    def _tx(self):
        with self._lock, self._conn:
            yield self._conn

    def close(self) -> None:
        self._conn.close()

    def add(self, records: list[dict]) -> int:
        now = datetime.now(timezone.utc).isoformat(timespec="seconds")
        rows = [
            (r["session_id"], r["domain"], r["category"], float(r["seconds"]),
             r["started_at"], r["ended_at"], now)
            for r in records
        ]
        with self._tx() as conn:
            conn.executemany(
                "INSERT INTO activity (session_id, domain, category, seconds, "
                "started_at, ended_at, received_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
                rows,
            )
        return len(rows)

    def sessions(self) -> list[dict]:
        with self._tx() as conn:
            rows = conn.execute(
                "SELECT session_id, MIN(started_at) AS started_at, MAX(ended_at) AS ended_at, "
                "SUM(seconds) AS seconds FROM activity GROUP BY session_id "
                "ORDER BY started_at DESC"
            ).fetchall()
        return [dict(r) for r in rows]

    def summary(self, session_id: str | None = None) -> dict:
        where, args = ("WHERE session_id = ?", (session_id,)) if session_id else ("", ())
        with self._tx() as conn:
            by_cat = conn.execute(
                f"SELECT category, SUM(seconds) AS seconds FROM activity {where} "
                "GROUP BY category ORDER BY seconds DESC", args
            ).fetchall()
            by_domain = conn.execute(
                f"SELECT domain, category, SUM(seconds) AS seconds FROM activity {where} "
                "GROUP BY domain, category ORDER BY seconds DESC", args
            ).fetchall()
        return {
            "session_id": session_id,
            "total_seconds": round(sum(r["seconds"] for r in by_cat), 1),
            "by_category": {r["category"]: round(r["seconds"], 1) for r in by_cat},
            "by_domain": [
                {"domain": r["domain"], "category": r["category"], "seconds": round(r["seconds"], 1)}
                for r in by_domain
            ],
        }

    def records(self, session_id: str) -> list[dict]:
        with self._tx() as conn:
            rows = conn.execute(
                "SELECT domain, category, seconds, started_at, ended_at FROM activity "
                "WHERE session_id = ? ORDER BY started_at", (session_id,)
            ).fetchall()
        return [dict(r) for r in rows]

    def delete_session(self, session_id: str) -> int:
        with self._tx() as conn:
            cur = conn.execute("DELETE FROM activity WHERE session_id = ?", (session_id,))
        return cur.rowcount
