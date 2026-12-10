"""Rebuild processed/master_dataset.csv from raw sources + the review log.

Usage:
    python collect_dataset.py            # build, validate, back up, write
    python collect_dataset.py --check    # build + validate only, write nothing

Raw files under dataset/raw/<source_type>/*.csv are discovered automatically
(deterministic order). Review decisions come from dataset/reviews/review_log.csv.
The previous master file is copied to dataset/backups/ before being replaced.
"""

from __future__ import annotations

import argparse
import json
import shutil
import sys
from datetime import datetime

import pandas as pd

import config
import dataset_tools as dt


def write_master(master: pd.DataFrame) -> str:
    """Write the master file, backing up the old one if content changes."""
    config.PROCESSED_DIR.mkdir(parents=True, exist_ok=True)
    new_csv = master.to_csv(index=False, lineterminator="\n")

    if config.MASTER_FILE.exists():
        old_csv = config.MASTER_FILE.read_text(encoding="utf-8")
        if old_csv == new_csv:
            return "unchanged"
        config.BACKUP_DIR.mkdir(parents=True, exist_ok=True)
        stamp = datetime.now().strftime("%Y%m%d_%H%M%S")
        backup = config.BACKUP_DIR / f"master_dataset_{stamp}.csv"
        shutil.copy2(config.MASTER_FILE, backup)
        print(f"Backed up previous master to {backup.relative_to(config.BASE_DIR)}")

    tmp = config.MASTER_FILE.with_suffix(".csv.tmp")
    tmp.write_text(new_csv, encoding="utf-8")
    tmp.replace(config.MASTER_FILE)
    return "written"


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--check", action="store_true", help="validate only")
    args = parser.parse_args(argv)

    try:
        master, report = dt.build_master()
        sources = dt.load_sources()
    except dt.DatasetError as exc:
        print(f"BUILD FAILED: {exc}")
        return 1

    print("Raw files (in load order):")
    for name in report.files:
        print(f"  {name}")
    print(f"Rows loaded: {report.rows_loaded}")
    print(f"Rejected by review: {len(report.rejected)} {report.rejected}")
    print(f"Exact duplicates dropped: {report.exact_duplicates_dropped}")
    print(f"Unreviewed (kept, excluded from training): {len(report.unreviewed)}")

    errors = dt.validate_master(master, sources)
    if errors:
        print("\nVALIDATION FAILED:")
        for err in errors:
            print(f"  - {err}")
        return 1

    summary = dt.summarize(master)
    print("\nSummary:", json.dumps(summary, indent=2))

    if args.check:
        print("\n--check: nothing written")
        return 0

    status = write_master(master)
    config.REPORTS_DIR.mkdir(parents=True, exist_ok=True)
    build_info = {
        "files": report.files,
        "rows_loaded": report.rows_loaded,
        "rejected": report.rejected,
        "exact_duplicates_dropped": report.exact_duplicates_dropped,
        "unreviewed": report.unreviewed,
        "summary": summary,
    }
    (config.REPORTS_DIR / "dataset_build.json").write_text(
        json.dumps(build_info, indent=2), encoding="utf-8"
    )
    near = dt.find_near_duplicates(master, dt.NEAR_DUP_WARN)
    near.to_csv(config.REPORTS_DIR / "near_duplicates.csv", index=False)
    print(f"\nMaster dataset {status}: {config.MASTER_FILE.relative_to(config.BASE_DIR)}")
    print(f"Near-duplicate pairs (>= {dt.NEAR_DUP_WARN}) for inspection: {len(near)}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
