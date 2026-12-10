"""Create deterministic, group-aware dataset splits.

Strategy (chosen because the dataset is small, ~130 independent groups):

* test  : ~20% of groups, held out and untouched until final evaluation.
* train : remaining ~80%, used for training. Model selection is done with
          grouped stratified cross-validation inside train (``cv_fold`` column)
          instead of a single tiny validation split, which would contain only
          ~4 groups per class.

No group_id ever appears in more than one split. Outputs go to
dataset/processed/splits/ together with split_metadata.json.
"""

from __future__ import annotations

import hashlib
import json
import sys

import pandas as pd
from sklearn.model_selection import StratifiedGroupKFold

import config
import dataset_tools as dt

TEST_FOLDS = 5      # 1 of 5 group folds -> ~20% test
CV_FOLDS = 5


def load_training_pool() -> pd.DataFrame:
    df = pd.read_csv(config.MASTER_FILE, dtype=str, keep_default_na=False)
    errors = dt.validate_master(df, dt.load_sources())
    if errors:
        raise dt.DatasetError(f"master dataset invalid: {errors}")
    df = df[df["reviewed"].str.lower() == "true"].reset_index(drop=True)
    # Sort for determinism independent of raw-file order.
    return df.sort_values("source_id").reset_index(drop=True)


def assign_folds(df: pd.DataFrame, n_splits: int, seed: int) -> pd.Series:
    folds = pd.Series(-1, index=df.index)
    sgkf = StratifiedGroupKFold(n_splits=n_splits, shuffle=True, random_state=seed)
    for fold, (_, idx) in enumerate(sgkf.split(df, df["label"], df["group_id"])):
        folds.iloc[idx] = fold
    return folds


def make_splits(df: pd.DataFrame, seed: int = config.RANDOM_SEED):
    test_fold = assign_folds(df, TEST_FOLDS, seed)
    test = df[test_fold == 0].copy()
    train = df[test_fold != 0].copy().reset_index(drop=True)
    train["cv_fold"] = assign_folds(train, CV_FOLDS, seed).values
    return train, test.reset_index(drop=True)


def check_leakage(train: pd.DataFrame, test: pd.DataFrame) -> list[str]:
    problems = []
    shared_groups = set(train["group_id"]) & set(test["group_id"])
    if shared_groups:
        problems.append(f"groups in both splits: {sorted(shared_groups)}")
    shared_text = set(train["text"].map(dt.normalize_text)) & set(
        test["text"].map(dt.normalize_text)
    )
    if shared_text:
        problems.append(f"identical texts in both splits: {sorted(shared_text)}")
    for fold in sorted(train["cv_fold"].unique()):
        inner = train[train["cv_fold"] == fold]["group_id"]
        outer = train[train["cv_fold"] != fold]["group_id"]
        if set(inner) & set(outer):
            problems.append(f"cv fold {fold} shares groups with other folds")
    if set(test["label"]) != set(config.LABELS):
        problems.append("test split is missing a label")
    return problems


def describe(df: pd.DataFrame) -> dict:
    return {
        "examples": int(len(df)),
        "groups": int(df["group_id"].nunique()),
        "examples_by_label": df["label"].value_counts().reindex(config.LABELS, fill_value=0).astype(int).to_dict(),
        "groups_by_label": df.groupby("label")["group_id"].nunique().reindex(config.LABELS, fill_value=0).astype(int).to_dict(),
    }


def main() -> int:
    df = load_training_pool()
    train, test = make_splits(df)
    problems = check_leakage(train, test)
    if problems:
        print("LEAKAGE CHECK FAILED:")
        for p in problems:
            print("  -", p)
        return 1

    config.SPLITS_DIR.mkdir(parents=True, exist_ok=True)
    train.to_csv(config.SPLITS_DIR / "train.csv", index=False, lineterminator="\n")
    test.to_csv(config.SPLITS_DIR / "test.csv", index=False, lineterminator="\n")

    master_hash = hashlib.sha256(config.MASTER_FILE.read_bytes()).hexdigest()
    meta = {
        "strategy": "StratifiedGroupKFold holdout (1/5 groups) + grouped 5-fold CV on train",
        "random_seed": config.RANDOM_SEED,
        "test_folds": TEST_FOLDS,
        "cv_folds": CV_FOLDS,
        "master_sha256": master_hash,
        "train": describe(train),
        "test": describe(test),
        "cv_folds_detail": {
            int(f): describe(train[train["cv_fold"] == f])
            for f in sorted(train["cv_fold"].unique())
        },
    }
    (config.SPLITS_DIR / "split_metadata.json").write_text(
        json.dumps(meta, indent=2), encoding="utf-8"
    )

    print("Leakage checks passed (no shared groups or texts).")
    for name in ("train", "test"):
        d = meta[name]
        print(f"\n{name}: {d['examples']} examples, {d['groups']} groups")
        for label in config.LABELS:
            print(f"  {label:<14} {d['examples_by_label'][label]:>3} examples "
                  f"{d['groups_by_label'][label]:>3} groups")
    print("\nCV folds (examples):",
          {f: d["examples"] for f, d in meta["cv_folds_detail"].items()})
    return 0


if __name__ == "__main__":
    sys.exit(main())
