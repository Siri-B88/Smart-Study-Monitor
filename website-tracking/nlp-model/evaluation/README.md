# Model comparison evaluation (2026-12-10)

**`realistic_titles_eval_20261210.csv` is a manually created evaluation set, not
reviewed real-world data.** The 64 page titles (16 per label) were written by an AI
assistant (Claude) in browser-title style and labelled against
`dataset/label_guidelines.md`. A human has not yet reviewed them. They are not
collected browsing data.

* This folder is outside `dataset/raw/`, so `collect_dataset.py` never adds these
  rows to training data. Keep it that way: once they are trained on, they can no
  longer be used for evaluation.
* `boundary=true` marks 10 judgment calls where the taxonomy has no obvious
  category (shopping, general news, search results, bare site names such as
  "WhatsApp Web", a calendar). They are labelled `uncertain` (or `focus_support`
  for the calendar), following guideline rule 2 and existing dataset precedent
  ("Search results", "Inbox (3)", "ChatGPT" are `uncertain`). Metrics are
  reported with and without them.
* 5 titles also appear verbatim in the training master ("Pomodoro study timer",
  "New Tab", "Untitled", "404 Not Found", "Access denied"). The
  `no_training_overlap` subset excludes them.
* None of the four domain-override texts (chatgpt.com, instagram.com,
  whatsapp.com, youtube.com) are in the set.

Run (read-only; checks model checksums before and after):

    python evaluation/compare_models.py

Outputs are in `results_20261210/`: `predictions.csv` (per-example predictions,
confidences and threshold sweep) and `metrics.json`.
