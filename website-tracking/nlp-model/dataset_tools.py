"""Reusable dataset loading, review and validation logic.

Data flow (raw files are the single source of truth):

    dataset/raw/<source_type>/*.csv  --load_raw_records-->  records
    dataset/reviews/review_log.csv   --apply_reviews----->  reviewed records
    build_master() -> dedupe -> validate -> processed/master_dataset.csv

Nothing in this module marks a record as reviewed on its own. A record is
reviewed only if its raw file says ``reviewed=true`` or the review log holds an
explicit decision for its ``source_id``.
"""

from __future__ import annotations

import re
from dataclasses import dataclass, field
from pathlib import Path

import pandas as pd
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.metrics.pairwise import cosine_similarity

import config

OPTIONAL_PROVENANCE_COLUMNS = [
    "source_url",
    "license",
    "attribution",
    "original_label",
    "notes",
]

REVIEW_COLUMNS = [
    "source_id",
    "decision",
    "label",
    "group_id",
    "reviewer",
    "review_date",
    "notes",
]
REVIEW_DECISIONS = {"approve", "relabel", "reject"}

SOURCE_COLUMNS = [
    "source_name",
    "source_type",
    "description",
    "license",
    "url",
    "revision",
    "attribution",
]

MASTER_COLUMNS = (
    config.REQUIRED_COLUMNS
    + OPTIONAL_PROVENANCE_COLUMNS
    + ["raw_file", "raw_label", "review_decision", "reviewer"]
)

# Near-duplicate thresholds on character n-gram TF-IDF cosine similarity.
NEAR_DUP_FAIL = 0.85   # different groups above this => validation error
NEAR_DUP_WARN = 0.60   # reported for manual inspection only


class DatasetError(ValueError):
    """Raised when a dataset file or record violates the schema."""


@dataclass
class BuildReport:
    files: list[str] = field(default_factory=list)
    rows_loaded: int = 0
    rejected: list[str] = field(default_factory=list)
    exact_duplicates_dropped: list[tuple[str, str]] = field(default_factory=list)
    unreviewed: list[str] = field(default_factory=list)


# ------------------------------------------------------------------ helpers
def normalize_text(text: object) -> str:
    """Lower-case, trim and collapse whitespace (used for duplicate checks)."""
    return re.sub(r"\s+", " ", str(text).lower()).strip()


def parse_bool(value: object, where: str) -> bool:
    text = str(value).strip().lower()
    if text in {"true", "1", "yes"}:
        return True
    if text in {"false", "0", "no"}:
        return False
    raise DatasetError(f"{where}: reviewed must be true/false, got {value!r}")


def discover_raw_files(raw_dir: Path = config.RAW_DIR) -> list[Path]:
    """Return raw CSV files in a deterministic order.

    Order: source type (public, manual, synthetic), then file name.
    Files whose name starts with '_' are ignored (scratch/notes).
    """
    files: list[Path] = []
    for source_type in config.SOURCE_TYPES:
        folder = raw_dir / source_type
        if folder.is_dir():
            files.extend(
                p for p in sorted(folder.glob("*.csv"))
                if not p.name.startswith("_")
            )
    return files


def _read_csv(path: Path) -> pd.DataFrame:
    # keep_default_na=False: empty cells stay "" so they are caught explicitly.
    return pd.read_csv(path, dtype=str, keep_default_na=False, encoding="utf-8")


def load_raw_file(path: Path, raw_dir: Path = config.RAW_DIR) -> pd.DataFrame:
    df = _read_csv(path)
    rel = path.relative_to(raw_dir).as_posix()

    missing = set(config.REQUIRED_COLUMNS) - set(df.columns)
    if missing:
        raise DatasetError(f"{rel}: missing columns {sorted(missing)}")
    unknown = set(df.columns) - set(config.REQUIRED_COLUMNS) - set(
        OPTIONAL_PROVENANCE_COLUMNS
    )
    if unknown:
        raise DatasetError(f"{rel}: unexpected columns {sorted(unknown)}")
    if df.empty:
        raise DatasetError(f"{rel}: file has no rows")

    for col in OPTIONAL_PROVENANCE_COLUMNS:
        if col not in df.columns:
            df[col] = ""

    for col in df.columns:
        df[col] = df[col].astype(str).str.strip()

    expected_type = path.parent.name
    for i, row in df.iterrows():
        where = f"{rel} row {i + 2}"
        for col in config.REQUIRED_COLUMNS:
            if row[col] == "":
                raise DatasetError(f"{where}: empty required field {col!r}")
        if row["label"] not in config.LABELS:
            raise DatasetError(f"{where}: invalid label {row['label']!r}")
        if row["source_type"] != expected_type:
            raise DatasetError(
                f"{where}: source_type {row['source_type']!r} does not match "
                f"folder {expected_type!r}"
            )
        if expected_type == "public" and not (row["license"] and row["source_url"]):
            raise DatasetError(f"{where}: public records need license and source_url")

    df["reviewed"] = [
        parse_bool(v, f"{rel} row {i + 2}") for i, v in enumerate(df["reviewed"])
    ]
    df["raw_file"] = rel
    df["raw_label"] = df["label"]
    df["review_decision"] = ""
    df["reviewer"] = ""
    return df[MASTER_COLUMNS]


def load_raw_records(raw_dir: Path = config.RAW_DIR) -> tuple[pd.DataFrame, list[str]]:
    files = discover_raw_files(raw_dir)
    if not files:
        raise DatasetError(f"No raw CSV files found under {raw_dir}")
    frames = [load_raw_file(p, raw_dir) for p in files]
    df = pd.concat(frames, ignore_index=True)

    dup_ids = df.loc[df["source_id"].duplicated(keep=False)]
    if not dup_ids.empty:
        detail = (
            dup_ids.groupby("source_id")["raw_file"]
            .apply(lambda s: sorted(set(s)))
            .to_dict()
        )
        raise DatasetError(f"Duplicate source_id values across raw files: {detail}")
    return df, [p.relative_to(raw_dir).as_posix() for p in files]


def load_review_log(path: Path = config.REVIEW_LOG) -> pd.DataFrame:
    if not path.exists():
        return pd.DataFrame(columns=REVIEW_COLUMNS)
    log = _read_csv(path)
    missing = set(REVIEW_COLUMNS) - set(log.columns)
    if missing:
        raise DatasetError(f"review log missing columns {sorted(missing)}")
    for col in REVIEW_COLUMNS:
        log[col] = log[col].astype(str).str.strip()

    for i, row in log.iterrows():
        where = f"review_log row {i + 2}"
        if row["decision"] not in REVIEW_DECISIONS:
            raise DatasetError(f"{where}: invalid decision {row['decision']!r}")
        if not row["reviewer"]:
            raise DatasetError(f"{where}: reviewer is required")
        if row["decision"] == "relabel" and row["label"] not in config.LABELS:
            raise DatasetError(f"{where}: relabel needs a valid label")
        if row["label"] and row["label"] not in config.LABELS:
            raise DatasetError(f"{where}: invalid label {row['label']!r}")
    if log["source_id"].duplicated().any():
        dups = log.loc[log["source_id"].duplicated(), "source_id"].tolist()
        raise DatasetError(f"review log has multiple decisions for {dups}")
    return log[REVIEW_COLUMNS]


def apply_reviews(
    records: pd.DataFrame, log: pd.DataFrame
) -> tuple[pd.DataFrame, list[str]]:
    """Apply explicit review decisions. Returns (kept records, rejected ids)."""
    records = records.copy()
    known = set(records["source_id"])
    orphan = sorted(set(log["source_id"]) - known)
    if orphan:
        raise DatasetError(f"review log references unknown source_ids: {orphan}")

    rejected: list[str] = []
    index = {sid: i for i, sid in records["source_id"].items()}
    for _, rev in log.iterrows():
        i = index[rev["source_id"]]
        if rev["decision"] == "reject":
            rejected.append(rev["source_id"])
            continue
        if rev["decision"] == "relabel":
            records.at[i, "label"] = rev["label"]
        elif rev["label"] and rev["label"] != records.at[i, "label"]:
            raise DatasetError(
                f"{rev['source_id']}: 'approve' with a different label; "
                "use decision=relabel"
            )
        if rev["group_id"]:
            records.at[i, "group_id"] = rev["group_id"]
        records.at[i, "reviewed"] = True
        records.at[i, "review_decision"] = rev["decision"]
        records.at[i, "reviewer"] = rev["reviewer"]

    kept = records[~records["source_id"].isin(rejected)].reset_index(drop=True)
    return kept, rejected


def drop_exact_duplicates(
    df: pd.DataFrame,
) -> tuple[pd.DataFrame, list[tuple[str, str]]]:
    """Drop exact (normalized) duplicate texts, keeping the first occurrence.

    Identical texts with different labels are an error, never auto-resolved.
    Returns (deduplicated frame, [(dropped_id, kept_id), ...]).
    """
    norm = df["text"].map(normalize_text)
    conflicts = df.groupby(norm)["label"].nunique()
    conflicts = conflicts[conflicts > 1]
    if not conflicts.empty:
        raise DatasetError(
            f"Identical texts with conflicting labels: {conflicts.index.tolist()}"
        )
    first_id = df.groupby(norm)["source_id"].transform("first")
    dup_mask = norm.duplicated(keep="first")
    dropped = list(zip(df.loc[dup_mask, "source_id"], first_id[dup_mask]))
    return df[~dup_mask].reset_index(drop=True), dropped


def find_near_duplicates(
    df: pd.DataFrame, threshold: float = NEAR_DUP_WARN
) -> pd.DataFrame:
    """Pairs of records whose texts are highly similar (char n-gram cosine)."""
    cols = ["id_a", "id_b", "similarity", "same_group", "same_label", "text_a", "text_b"]
    if len(df) < 2:
        return pd.DataFrame(columns=cols)
    texts = df["text"].map(normalize_text).tolist()
    vec = TfidfVectorizer(analyzer="char_wb", ngram_range=(3, 5))
    sim = cosine_similarity(vec.fit_transform(texts))
    rows = []
    n = len(df)
    for a in range(n):
        for b in range(a + 1, n):
            if sim[a, b] >= threshold:
                ra, rb = df.iloc[a], df.iloc[b]
                rows.append((
                    ra["source_id"], rb["source_id"], round(float(sim[a, b]), 3),
                    ra["group_id"] == rb["group_id"], ra["label"] == rb["label"],
                    ra["text"], rb["text"],
                ))
    out = pd.DataFrame(rows, columns=cols)
    return out.sort_values("similarity", ascending=False).reset_index(drop=True)


def load_sources(path: Path = config.SOURCES_FILE) -> pd.DataFrame:
    if not path.exists():
        raise DatasetError(f"Source registry not found: {path}")
    src = _read_csv(path)
    missing = set(SOURCE_COLUMNS) - set(src.columns)
    if missing:
        raise DatasetError(f"sources.csv missing columns {sorted(missing)}")
    if src["source_name"].duplicated().any():
        raise DatasetError("sources.csv has duplicate source_name values")
    return src


# ------------------------------------------------------------------ validation
def validate_master(
    df: pd.DataFrame,
    sources: pd.DataFrame | None = None,
    require_reviewed: bool = False,
) -> list[str]:
    """Return a list of validation errors (empty list == valid)."""
    errors: list[str] = []
    missing = set(config.REQUIRED_COLUMNS) - set(df.columns)
    if missing:
        return [f"missing columns {sorted(missing)}"]

    for col in config.REQUIRED_COLUMNS:
        blank = df[col].isna() | (df[col].astype(str).str.strip() == "")
        if blank.any():
            errors.append(f"{blank.sum()} empty values in {col!r}")

    bad_labels = set(df["label"]) - set(config.LABELS)
    if bad_labels:
        errors.append(f"invalid labels {sorted(bad_labels)}")
    bad_types = set(df["source_type"]) - set(config.SOURCE_TYPES)
    if bad_types:
        errors.append(f"invalid source types {sorted(bad_types)}")
    if df["source_id"].duplicated().any():
        errors.append("duplicate source_id values")

    reviewed = df["reviewed"].astype(str).str.lower().map(
        {"true": True, "false": False}
    )
    if reviewed.isna().any():
        errors.append("reviewed column contains non-boolean values")
    elif require_reviewed and not reviewed.all():
        errors.append(f"{(~reviewed).sum()} unreviewed records")

    norm = df["text"].map(normalize_text)
    if norm.duplicated().any():
        errors.append(f"{norm.duplicated().sum()} exact duplicate texts")

    multi = df.groupby("group_id")["label"].nunique()
    if (multi > 1).any():
        errors.append(f"groups with multiple labels: {multi[multi > 1].index.tolist()}")

    near = find_near_duplicates(df, NEAR_DUP_FAIL)
    leaky = near[~near["same_group"]]
    if not leaky.empty:
        pairs = list(zip(leaky["id_a"], leaky["id_b"]))
        errors.append(f"near-duplicates in different groups: {pairs}")

    if sources is not None:
        unknown = set(df["source_name"]) - set(sources["source_name"])
        if unknown:
            errors.append(f"source_name not registered in sources.csv: {sorted(unknown)}")
        public = df[df["source_type"] == "public"]
        if not public.empty and (
            (public["license"].astype(str).str.strip() == "").any()
            or (public["source_url"].astype(str).str.strip() == "").any()
        ):
            errors.append("public records missing license or source_url")
    return errors


def summarize(df: pd.DataFrame) -> dict:
    reviewed = df[df["reviewed"].astype(str).str.lower() == "true"]
    return {
        "total": len(df),
        "reviewed": len(reviewed),
        "by_label": reviewed["label"].value_counts().reindex(config.LABELS, fill_value=0).to_dict(),
        "groups_by_label": reviewed.groupby("label")["group_id"].nunique()
        .reindex(config.LABELS, fill_value=0).to_dict(),
        "by_source_type": reviewed["source_type"].value_counts().to_dict(),
    }


# ------------------------------------------------------------------ build
def build_master(
    raw_dir: Path = config.RAW_DIR,
    review_log: Path = config.REVIEW_LOG,
) -> tuple[pd.DataFrame, BuildReport]:
    """Rebuild the master dataset deterministically from raw files + reviews."""
    report = BuildReport()
    records, report.files = load_raw_records(raw_dir)
    report.rows_loaded = len(records)

    records, report.rejected = apply_reviews(records, load_review_log(review_log))
    records, report.exact_duplicates_dropped = drop_exact_duplicates(records)
    report.unreviewed = records.loc[~records["reviewed"], "source_id"].tolist()
    return records[MASTER_COLUMNS], report
