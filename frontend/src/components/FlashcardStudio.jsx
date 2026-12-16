
import { useState } from "react";

import {
  Layers,
  Brain,
  Lightbulb,
  ArrowLeft,
  ArrowRight,
  RotateCcw,
  CheckCircle,
  BookOpen
} from "lucide-react";

import "./LearningStudio.css";
import SaveLearningProgress from "./SaveLearningProgress";

export default function FlashcardStudio({
  cards = [],
  sources = [],
   activityId,
  token
}) {

  const [index, setIndex] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [understood, setUnderstood] = useState([]);
  const [completed, setCompleted] = useState(false);

  if (!cards.length) {
    return <p>No flashcards available.</p>;
  }

  const card = cards[index];

  const source = sources.find(
    item =>
      item.reference === card.source_reference
  );

  const progress = Math.round(
    understood.length / cards.length * 100
  );


  function navigate(nextIndex) {

    setIndex(
      Math.max(
        0,
        Math.min(nextIndex, cards.length - 1)
      )
    );

    setFlipped(false);
  }


  function markUnderstood() {

    const updated = [
      ...new Set([...understood, index])
    ];

    setUnderstood(updated);

    if (updated.length === cards.length) {

      setCompleted(true);

    } else {

      const next = cards.findIndex(
        (_, i) => !updated.includes(i)
      );

      navigate(next);
    }
  }


  function studyAgain() {

    setUnderstood(previous =>
      previous.filter(item => item !== index)
    );

    navigate((index + 1) % cards.length);
  }


  function restart() {

    setIndex(0);
    setFlipped(false);
    setUnderstood([]);
    setCompleted(false);
  }


  return (

    <section className="learning-studio flashcard-studio">

      <header className="studio-header">

        <Layers size={25} />

        <div>
          <h3>My Revision Studio</h3>
          <p>Learn one concept at a time</p>
        </div>

        <span className="studio-count">
          {index + 1} / {cards.length}
        </span>

      </header>


      <div className="studio-progress">

        <div
          style={{ width: `${progress}%` }}
        />

      </div>

      <p className="studio-progress-label">
        {understood.length} of {cards.length}
        {" "}flashcards understood
      </p>


      {completed ? (

        <div className="studio-completed">

          <CheckCircle size={55} />

          <h2>Revision complete!</h2>

          <p>
            You have marked every flashcard
            as understood.
          </p>
<SaveLearningProgress
  activityId={activityId}
  token={token}
  understood={understood}
/>
          <button onClick={restart}>
            <RotateCcw size={18} />
            Revise again
          </button>

        </div>

      ) : (

        <>

          <button

            type="button"

            className={
              `flashcard-face ${
                flipped ? "answer-face" : ""
              }`
            }

            aria-pressed={flipped}

            onClick={() => setFlipped(!flipped)}

          >

            <span className="flashcard-label">

              {flipped
                ? "ANSWER"
                : `QUESTION ${index + 1}`}

            </span>

            {flipped
              ? <Lightbulb size={42} />
              : <Brain size={42} />
            }

            <h3>

              {flipped
                ? card.answer
                : card.question}

            </h3>

            <span className="flashcard-hint">

              Click to reveal {
                flipped ? "question" : "answer"
              }

            </span>

          </button>


          {flipped && source && (

            <details className="studio-source">

              <summary>
                <BookOpen size={16} />

                {source.filename}
                {" · Page "}{source.page}
              </summary>

              <p>{source.excerpt}</p>

            </details>

          )}


          <div className="studio-navigation">

            <button

              disabled={index === 0}

              onClick={() => navigate(index - 1)}

            >
              <ArrowLeft size={17} />
              Previous
            </button>


            <button
              onClick={() => setFlipped(!flipped)}
            >
              <RotateCcw size={17} />
              Flip
            </button>


            <button

              disabled={index === cards.length - 1}

              onClick={() => navigate(index + 1)}

            >
              Next
              <ArrowRight size={17} />
            </button>

          </div>


          <div className="studio-actions">

            <button

              className="studio-secondary"

              onClick={studyAgain}

            >
              Study again
            </button>


            <button

              className="studio-primary"

              disabled={!flipped}

              onClick={markUnderstood}

            >
              <CheckCircle size={18} />
              I understood
            </button>

          </div>

        </>

      )}

    </section>
  );
}
