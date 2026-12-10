"""Phase 1 tests: dataset loading, review handling and integrity."""

from __future__ import annotations

import hashlib
from pathlib import Path

import pandas as pd
import pytest

import config
import dataset_tools as dt

HEADER = "text,label,source_type,source_name,source_id,group_id,reviewed\n"
REVIEW_HEADER = ",".join(dt.REVIEW_COLUMNS) + "\n"


def make_raw(tmp_path: Path, files: dict[str, str]) -> Path:
    raw = tmp_path / "raw"
    for rel, body in files.items():
        path = raw / rel
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(body, encoding="utf-8")
    return raw


def write_log(tmp_path: Path, body: str) -> Path:
    path = tmp_path / "review_log.csv"
    path.write_text(REVIEW_HEADER + body, encoding="utf-8")
    return path


GOOD = HEADER + (
    "Python loops tutorial,educational,manual,m,M1,g1,true\n"
    "Funny cat clips,entertainment,manual,m,M2,g2,false\n"
)


# ---------------------------------------------------------------- discovery
def test_discovery_is_deterministic_and_ignores_underscore(tmp_path):
    raw = make_raw(tmp_path, {
        "synthetic/b.csv": GOOD.replace("M1", "S1").replace("M2", "S2").replace(",manual,", ",synthetic,"),
        "synthetic/a.csv": GOOD.replace("M1", "S3").replace("M2", "S4").replace(",manual,", ",synthetic,"),
        "manual/x.csv": GOOD,
        "manual/_scratch.csv": "junk",
    })
    names = [p.relative_to(raw).as_posix() for p in dt.discover_raw_files(raw)]
    assert names == ["manual/x.csv", "synthetic/a.csv", "synthetic/b.csv"]


# ---------------------------------------------------------------- schema
@pytest.mark.parametrize("body, message", [
    ("text,label\nx,educational\n", "missing columns"),
    (HEADER + "x,science,manual,m,M1,g1,true\n", "invalid label"),
    (HEADER + "x,educational,synthetic,m,M1,g1,true\n", "does not match folder"),
    (HEADER + ",educational,manual,m,M1,g1,true\n", "empty required field"),
    (HEADER + "x,educational,manual,m,M1,,true\n", "empty required field"),
    (HEADER + "x,educational,manual,m,M1,g1,maybe\n", "reviewed must be"),
    (HEADER, "no rows"),
    (HEADER.strip() + ",extra\nx,educational,manual,m,M1,g1,true,1\n", "unexpected columns"),
])
def test_schema_violations_are_rejected(tmp_path, body, message):
    raw = make_raw(tmp_path, {"manual/bad.csv": body})
    with pytest.raises(dt.DatasetError, match=message):
        dt.load_raw_records(raw)


def test_public_rows_require_license_and_url(tmp_path):
    raw = make_raw(tmp_path, {"public/p.csv": HEADER + "x,educational,public,p,P1,g1,false\n"})
    with pytest.raises(dt.DatasetError, match="license and source_url"):
        dt.load_raw_records(raw)


def test_duplicate_source_ids_across_files_fail(tmp_path):
    raw = make_raw(tmp_path, {"manual/a.csv": GOOD, "manual/b.csv": GOOD})
    with pytest.raises(dt.DatasetError, match="Duplicate source_id"):
        dt.load_raw_records(raw)


# ---------------------------------------------------------------- reviews
def test_unreviewed_records_are_not_auto_reviewed(tmp_path):
    raw = make_raw(tmp_path, {"manual/a.csv": GOOD})
    master, report = dt.build_master(raw, tmp_path / "missing_log.csv")
    assert report.unreviewed == ["M2"]
    assert master.set_index("source_id").loc["M2", "reviewed"] == False  # noqa: E712


def test_review_decisions_apply(tmp_path):
    raw = make_raw(tmp_path, {"manual/a.csv": GOOD + "Spam page,uncertain,manual,m,M3,g3,false\n"})
    log = write_log(tmp_path, (
        "M2,relabel,uncertain,g9,alice,2026-01-01,\n"
        "M3,reject,,,alice,2026-01-01,spam\n"
    ))
    master, report = dt.build_master(raw, log)
    row = master.set_index("source_id").loc["M2"]
    assert row["label"] == "uncertain" and row["raw_label"] == "entertainment"
    assert row["group_id"] == "g9" and row["reviewed"] == True  # noqa: E712
    assert row["reviewer"] == "alice"
    assert report.rejected == ["M3"] and "M3" not in set(master["source_id"])


@pytest.mark.parametrize("body, message", [
    ("M2,approve,uncertain,,alice,d,\n", "use decision=relabel"),
    ("ZZZ,approve,,,alice,d,\n", "unknown source_ids"),
    ("M2,approve,,,,d,\n", "reviewer is required"),
    ("M2,keep,,,alice,d,\n", "invalid decision"),
    ("M2,approve,,,alice,d,\nM2,reject,,,alice,d,\n", "multiple decisions"),
])
def test_invalid_review_log_entries(tmp_path, body, message):
    raw = make_raw(tmp_path, {"manual/a.csv": GOOD})
    with pytest.raises(dt.DatasetError, match=message):
        dt.build_master(raw, write_log(tmp_path, body))


# ---------------------------------------------------------------- duplicates
def test_conflicting_exact_duplicates_fail(tmp_path):
    raw = make_raw(tmp_path, {"manual/a.csv": GOOD + "python LOOPS   tutorial,entertainment,manual,m,M3,g3,true\n"})
    with pytest.raises(dt.DatasetError, match="conflicting labels"):
        dt.build_master(raw, tmp_path / "none.csv")


def test_same_label_exact_duplicates_are_dropped_and_reported(tmp_path):
    raw = make_raw(tmp_path, {"manual/a.csv": GOOD + "Python loops  TUTORIAL,educational,manual,m,M3,g1,true\n"})
    master, report = dt.build_master(raw, tmp_path / "none.csv")
    assert report.exact_duplicates_dropped == [("M3", "M1")]
    assert len(master) == 2


def test_near_duplicates_in_different_groups_fail_validation():
    # Similarity is TF-IDF based, so use a small realistic corpus.
    texts = ["Untitled webpage with no content", "Untitled webpage with no contents",
             "Calculus lecture notes",
             "Funny cat videos", "Pomodoro study timer"]
    df = pd.DataFrame({
        "text": texts, "label": ["uncertain", "uncertain", "educational",
                                 "entertainment", "focus_support"],
        "source_type": ["manual"] * 5, "source_name": ["m"] * 5,
        "source_id": list("ABCDE"), "group_id": ["g1", "g2", "g3", "g4", "g5"],
        "reviewed": ["True"] * 5,
    })
    assert any("near-duplicates" in e for e in dt.validate_master(df))
    df.loc[1, "group_id"] = "g1"
    assert dt.validate_master(df) == []


# ---------------------------------------------------------------- real data
@pytest.fixture(scope="module")
def real_master():
    master, report = dt.build_master()
    return master, report


def test_real_dataset_passes_all_checks(real_master):
    master, _ = real_master
    assert dt.validate_master(master, dt.load_sources(), require_reviewed=True) == []


def test_real_dataset_is_reproducible(real_master):
    master, _ = real_master
    on_disk = pd.read_csv(config.MASTER_FILE, dtype=str, keep_default_na=False)
    assert on_disk.equals(master.astype(str).reset_index(drop=True))


def test_real_dataset_is_roughly_balanced(real_master):
    master, _ = real_master
    counts = master["label"].value_counts()
    assert set(counts.index) == set(config.LABELS)
    assert counts.min() >= 45 and counts.max() - counts.min() <= 5


def test_original_examples_preserved():
    original = pd.read_csv(config.DATASET_DIR / "website_samples.csv")
    raw = pd.read_csv(config.RAW_DIR / "manual" / "original_bert_examples.csv")
    assert raw["text"].tolist() == original["text"].str.strip().tolist()
    assert raw["label"].tolist() == original["label"].tolist()


def test_raw_batch_files_are_not_copies_of_each_other():
    digests = {}
    for path in dt.discover_raw_files():
        digest = hashlib.sha256(path.read_bytes()).hexdigest()
        assert digest not in digests, f"{path.name} duplicates {digests.get(digest)}"
        digests[digest] = path.name


def test_per_label_files_contain_only_their_label():
    for path in (config.RAW_DIR / "synthetic").glob("*_batch_02.csv"):
        expected = path.name.replace("_batch_02.csv", "")
        assert set(pd.read_csv(path)["label"]) == {expected}, path.name


def test_public_records_carry_attribution(real_master):
    master, _ = real_master
    public = master[master["source_type"] == "public"]
    assert not public.empty
    assert (public["license"] != "").all() and (public["attribution"] != "").all()
    assert (public["source_url"].str.startswith("https://")).all()
