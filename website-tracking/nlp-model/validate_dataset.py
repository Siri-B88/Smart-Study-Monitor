"""Quality report for processed/master_dataset.csv.

Exits with status 0 only when every check passes, so it can be used in CI.
Pass --require-reviewed to also fail when unreviewed records are present.
"""

from __future__ import annotations

import argparse
import sys

import pandas as pd

import config
import dataset_tools as dt


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Validate the master dataset")
    parser.add_argument("--require-reviewed", action="store_true")
    args = parser.parse_args(argv)

    df = pd.read_csv(config.MASTER_FILE, dtype=str, keep_default_na=False)
    print("DATASET QUALITY REPORT")
    print("-" * 40)
    print("Total records:", len(df))

    summary = dt.summarize(df)
    print("Reviewed records:", summary["reviewed"])
    print("\nReviewed examples / independent groups per label:")
    for label in config.LABELS:
        print(f"  {label:<14} {summary['by_label'][label]:>4} examples  "
              f"{summary['groups_by_label'][label]:>3} groups")
    print("\nBy source type:", summary["by_source_type"])

    # Reproducibility: the file on disk must equal a fresh rebuild.
    rebuilt, _ = dt.build_master()
    on_disk = df.reset_index(drop=True)
    fresh = rebuilt.astype(str).reset_index(drop=True)
    reproducible = on_disk.equals(fresh)
    print("\nReproducible from raw sources:", reproducible)

    errors = dt.validate_master(
        df, dt.load_sources(), require_reviewed=args.require_reviewed
    )
    if not reproducible:
        errors.append("master file differs from a fresh rebuild; run collect_dataset.py")

    near = dt.find_near_duplicates(df, dt.NEAR_DUP_WARN)
    cross = near[~near["same_group"]]
    print(f"Near-duplicate pairs >= {dt.NEAR_DUP_WARN} in different groups "
          f"(warning, inspect manually): {len(cross)}")

    if errors:
        print("\nRESULT: VALIDATION FAILED")
        for err in errors:
            print("  -", err)
        return 1
    print("\nRESULT: VALIDATION PASSED")
    return 0


if __name__ == "__main__":
    sys.exit(main())
