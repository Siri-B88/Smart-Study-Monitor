# Approach 1 evaluation: frozen BERT + Logistic Regression

Generated 2026-11-29 by `evaluate.py` (raw numbers in `evaluation.json`,
per-example predictions in `test_predictions.csv`).

## Setup

| Item | Value |
|------|-------|
| Encoder | `google-bert/bert-base-uncased`, frozen, attention-mask mean pooling, max 128 tokens |
| Classifier | Logistic Regression, `class_weight=balanced`, C=0.1, no scaling |
| Model selection | Grouped stratified 5-fold CV on train only (macro F1 0.942 ± 0.057; all 10 configs within 0.93–0.94, i.e. selection is not meaningful at this data size) |
| Train | 160 examples / 103 groups |
| Test (untouched until this run) | 40 examples / 26 groups, 10 per class |
| Low-confidence threshold | 0.40, chosen from out-of-fold train predictions (lowest threshold with ≥95% OOF accuracy) |

## Test-set results

| Metric | Value | 95% CI (group bootstrap) |
|--------|-------|--------------------------|
| Accuracy | 0.975 | 0.919 – 1.000 |
| Macro F1 | 0.975 | 0.896 – 1.000 |
| Weighted F1 | 0.975 | |

| Class | Precision | Recall | F1 | Support |
|-------|-----------|--------|----|---------|
| educational | 1.000 | 1.000 | 1.000 | 10 |
| entertainment | 1.000 | 0.900 | 0.947 | 10 |
| focus_support | 1.000 | 1.000 | 1.000 | 10 |
| uncertain | 0.909 | 1.000 | 0.952 | 10 |

Confusion matrix (rows = true, columns = predicted; order educational,
entertainment, focus_support, uncertain):

```
[10  0  0  0]
[ 0  9  0  1]
[ 0  0 10  0]
[ 0  0  0 10]
```

Misclassified: `Funny gaming moments` (entertainment → uncertain, confidence
0.49, not flagged as low-confidence).

Accuracy by source type: manual 0.80 (n=5), public 1.00 (n=8), synthetic 1.00 (n=27).

Latency (CPU, one request at a time, BERT + classifier): median 115 ms,
p95 202 ms. Classifier artifact: 13 KB; BERT weights (~420 MB) come from the
Hugging Face cache.

## Out-of-distribution probe (qualitative, not a metric)

18 realistic browser titles that are not in the dataset (expected labels
chosen by the developer): 15/18 matched. Failures:

| Title | Expected | Got |
|-------|----------|-----|
| Khan Academy \| Free Online Courses, Lessons & Practice | educational | uncertain (low confidence; raw entertainment 0.39) |
| Photosynthesis - Wikipedia | educational | uncertain (low confidence; raw educational 0.37) |
| Notion – Your connected workspace | focus_support | uncertain (0.66) |

## Limitations — read before quoting the numbers

1. **The test set is tiny** (40 examples, 26 groups). One error moves accuracy by 2.5 points;
   the CI lower bound for macro F1 is ~0.90.
2. **The test set looks like the training set.** 68% of test examples are synthetic and
   written in the same style as the training data. The near-perfect score
   mostly measures in-distribution fit; the only manual-source example in the
   errors and the OOD probe show that real titles are harder.
3. **Probabilities are not calibrated.** The 0.40 threshold only routes weak
   predictions to `uncertain`; it is not a probability of correctness.
4. **Taxonomy gap.** There is no "other/neutral" class, so shopping, e-mail,
   social media and generic app pages are expected to be `uncertain`.
5. **Brand-only titles** ("YouTube", "Instagram") are classified as
   `uncertain`, which is the intended behaviour under the labeling rules, but
   it means platform-level distraction must be handled by the user's own rules,
   not the model.
---

# Approach 1 Evaluation — Updated Experiment: Frozen BERT + Logistic Regression

Generated 2026-12-08 by `evaluate.py`. Raw metrics are in `evaluation.json`; per-example predictions are in `test_predictions.csv`.

## Dataset

| Item | Value |
|---|---:|
| Total reviewed examples | 232 |
| Educational | 54 |
| Entertainment | 62 |
| Focus support | 61 |
| Uncertain | 55 |
| Total groups | 159 |
| Training examples | 185 |
| Training groups | 127 |
| Test examples | 47 |
| Test groups | 32 |

All 232 examples were reviewed. One previously rejected example (`B3_FOC_025`) remains excluded.

## Setup

| Item | Value |
|---|---|
| Encoder | `google-bert/bert-base-uncased` |
| Encoder status | Frozen |
| Embedding dimensions | 768 |
| Pooling | `attention_mask_mean` |
| Classifier | Logistic Regression |
| Selected C | 0.01 |
| Feature scaling | Enabled |
| Model selection | Grouped stratified 5-fold CV |
| CV macro F1 | 0.958 ± 0.021 |
| Confidence threshold | 0.30 |
| Threshold selection | Out-of-fold training predictions |

The BERT encoder extracts embeddings. Logistic Regression performs the final four-class classification.

## Test-set results

| Metric | Value | 95% CI (group bootstrap) |
|---|---:|---:|
| Accuracy | 0.979 | 0.929–1.000 |
| Macro F1 | 0.978 | 0.926–1.000 |
| Weighted F1 | 0.979 | — |

### Per-class performance

| Class | Precision | Recall | F1 | Support |
|---|---:|---:|---:|---:|
| Educational | 0.909 | 1.000 | 0.952 | 10 |
| Entertainment | 1.000 | 0.923 | 0.960 | 13 |
| Focus support | 1.000 | 1.000 | 1.000 | 13 |
| Uncertain | 1.000 | 1.000 | 1.000 | 11 |

### Confusion matrix

Rows = true labels; columns = predicted labels.

```text
                 Educational  Entertainment  Focus  Uncertain
Educational          10             0           0       0
Entertainment         1            12           0       0
Focus support         0             0          13       0
Uncertain             0             0           0      11
```

### Misclassified example

- Title: `Album Review: Tom Rogerson with Brian Eno - Finding Shore / Releases / Releases // Drowned In Sound`
- Source ID: `PUB_MLW_41094`
- Actual: `entertainment`
- Predicted: `educational`
- Confidence: 0.474

The original dataset contained both Entertainment and Education labels for this example. The manually reviewed project label remains entertainment. The example was not relabeled.

## Additional metrics

| Metric | Result |
|---|---:|
| Accuracy — manual source | 1.000 |
| Accuracy — public source | 0.875 |
| Accuracy — synthetic source | 1.000 |
| Low-confidence fraction | 0.000 |
| Accuracy when confident | 0.979 |
| Mean latency | 33.7 ms |
| Median latency | 31.9 ms |
| P95 latency | 44.6 ms |
| Device | CPU |
| Latency requests | 60 |
| Classifier artifact | 31.6 KB |
| BERT weights | Approximately 420 MB, loaded from Hugging Face cache |

## Leakage checks

- No shared groups between training and test sets.
- No shared texts between training and test sets.
- Five grouped cross-validation folds.
- Each CV fold contained 37 examples.

## Limitations

1. **Small test set:** The held-out test set contains only 47 examples and 32 groups. The confidence intervals are therefore important when interpreting the results.
2. **Dataset composition:** The dataset contains synthetic, manual and public examples. Strong test performance does not guarantee equivalent performance on arbitrary real-world websites.
3. **Probability calibration:** The classifier's confidence scores are not calibrated probabilities of correctness.
4. **Confidence threshold:** The threshold of 0.30 was selected using out-of-fold training predictions. No test examples fell below this threshold, but this does not establish that every prediction is reliable.
5. **Taxonomy limitations:** The classifier has four labels and no separate neutral or other category.
6. **Ambiguous titles:** Music reviews, generic platform names and titles with multiple possible interpretations may remain difficult to classify.
7. **OOD evaluation:** The previous 18-example out-of-distribution probe belongs to the November experiment. It must not be presented as a December evaluation result because it has not been rerun on this updated model.

## Experiment conclusion

The updated frozen BERT + Logistic Regression classifier achieved 97.9% accuracy and 0.978 macro F1 on a held-out test set of 47 examples.

The grouped cross-validation macro F1 was 0.958 ± 0.021.

These results indicate strong performance on the current dataset. Further testing with independently collected real-world website titles is required to establish generalization beyond the dataset.
