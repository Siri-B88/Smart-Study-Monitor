"""Phase 2 tests: deterministic, leakage-free group splits."""

from __future__ import annotations

import hashlib
import json

import pandas as pd
import pytest

import config
import prepare_dataset as prep


@pytest.fixture(scope="module")
def splits():
    df = prep.load_training_pool()
    return df, *prep.make_splits(df)


def test_splits_cover_dataset_exactly_once(splits):
    df, train, test = splits
    ids = list(train["source_id"]) + list(test["source_id"])
    assert sorted(ids) == sorted(df["source_id"]) and len(ids) == len(set(ids))


def test_no_leakage(splits):
    _, train, test = splits
    assert prep.check_leakage(train, test) == []


def test_splits_are_deterministic(splits):
    df, train, test = splits
    train2, test2 = prep.make_splits(df.sample(frac=1, random_state=1).sort_values("source_id").reset_index(drop=True))
    assert train["source_id"].tolist() == train2["source_id"].tolist()
    assert test["source_id"].tolist() == test2["source_id"].tolist()


def test_all_labels_in_every_split_and_fold(splits):
    _, train, test = splits
    assert set(test["label"]) == set(config.LABELS)
    for fold in range(prep.CV_FOLDS):
        assert set(train.loc[train["cv_fold"] == fold, "label"]) == set(config.LABELS)


def test_leakage_check_detects_shared_group(splits):
    _, train, test = splits
    bad_test = pd.concat([test, train.head(1).drop(columns="cv_fold")])
    assert any("groups in both" in p for p in prep.check_leakage(train, bad_test))


def test_saved_split_files_match_current_master():
    meta = json.loads((config.SPLITS_DIR / "split_metadata.json").read_text())
    assert meta["master_sha256"] == hashlib.sha256(config.MASTER_FILE.read_bytes()).hexdigest()
    train = pd.read_csv(config.SPLITS_DIR / "train.csv", dtype=str, keep_default_na=False)
    test = pd.read_csv(config.SPLITS_DIR / "test.csv", dtype=str, keep_default_na=False)
    assert set(train["group_id"]).isdisjoint(test["group_id"])
    assert meta["train"]["examples"] == len(train) and meta["test"]["examples"] == len(test)
