
import { useRef, useState } from "react";

import {
  Save,
  CheckCircle,
  LoaderCircle
} from "lucide-react";

import { apiRequest } from "../services/api";

export default function SaveLearningProgress({
  activityId,
  token,
  answers = [],
  understood = []
}) {

  const attemptKey = useRef(null);

  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState("");

  const [result, setResult] = useState(null);

  async function saveProgress() {

    if (saving || saved || !activityId) return;

    setSaving(true);
    setError("");

    if (!attemptKey.current) {

      attemptKey.current = crypto.randomUUID();

    }

    try {

      const data = await apiRequest(

        "/learning/attempts",

        "POST",

        {
          activity_id: activityId,
          attempt_key: attemptKey.current,
          answers: answers,
          understood: understood
        },

        token

      );

      setResult(data);
      setSaved(true);

    } catch (err) {

      setError(
        err.message || "Unable to save progress"
      );

    } finally {

      setSaving(false);

    }
  }

  return (

    <div className="learning-save-panel">

      {saved ? (

        <div className="learning-saved-message">

          <CheckCircle size={23} />

          <div>

            <strong>Progress saved!</strong>

            <p>
              Your learning history has been updated.
            </p>

            {result?.mode === "quiz" && (

              <p>
                Verified score: {result.score}
                /{result.total}
              </p>

            )}

          </div>

        </div>

      ) : (

        <button

          className="studio-primary save-learning-button"

          disabled={saving || !activityId}

          onClick={saveProgress}

        >

          {saving ? (

            <LoaderCircle
              size={19}
              className="curious-spin"
            />

          ) : (

            <Save size={19} />

          )}

          {saving
            ? "Saving progress..."
            : "Save to my learning journey"}

        </button>

      )}

      {!activityId && (

        <p className="learning-save-error">
          Generate a new activity to enable saving.
        </p>

      )}

      {error && (

        <p
          className="learning-save-error"
          role="alert"
        >
          {error}
        </p>

      )}

    </div>

  );
}