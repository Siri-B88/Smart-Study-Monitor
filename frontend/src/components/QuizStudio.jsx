
import { useState } from "react";
import SaveLearningProgress from "./SaveLearningProgress";
import {
  GraduationCap,
  ArrowLeft,
  ArrowRight,
  CheckCircle,
  XCircle,
  Award,
  RotateCcw,
  BookOpen
} from "lucide-react";

import "./LearningStudio.css";


export default function QuizStudio({
  questions = [],
  sources = [],
 activityId,
  token

}) {

  const [index, setIndex] = useState(0);
  const [answers, setAnswers] = useState({});
  const [finished, setFinished] = useState(false);

  if (!questions.length) {
    return <p>No quiz questions available.</p>;
  }

  const question = questions[index];

  const answeredCount =
    Object.keys(answers).length;

  const score = questions.filter(

    (item, i) =>
      answers[i] === item.correct_index

  ).length;

  const percentage = Math.round(
    score / questions.length * 100
  );


  function selectAnswer(optionIndex) {

    setAnswers(previous => ({
      ...previous,
      [index]: optionIndex
    }));
  }


  function nextQuestion() {

    if (index < questions.length - 1) {

      setIndex(index + 1);

    } else if (
      answeredCount === questions.length
    ) {

      setFinished(true);
    }
  }


  function restart() {

    setIndex(0);
    setAnswers({});
    setFinished(false);
  }


  return (

    <section className="learning-studio quiz-studio">

      <header className="studio-header">

        <GraduationCap size={27} />

        <div>
          <h3>Knowledge Challenge</h3>
          <p>Practice what you have learned</p>
        </div>

        <span className="studio-count">

          {finished
            ? "Completed"
            : `${index + 1}/${questions.length}`}

        </span>

      </header>


      {!finished ? (

        <>

          <div className="studio-progress">

            <div
              style={{
                width:
                  `${answeredCount /
                    questions.length * 100}%`
              }}
            />

          </div>

          <p className="studio-progress-label">

            {answeredCount} of {questions.length}
            {" "}questions answered

          </p>


          <div className="quiz-question">

            <span>QUESTION {index + 1}</span>

            <h3>{question.question}</h3>

          </div>


          <div

            className="quiz-options"

            role="group"

            aria-label="Answer options"

          >

            {question.options.map((option, i) => (

              <button

                key={i}

                aria-pressed={answers[index] === i}

                className={
                  `quiz-option ${
                    answers[index] === i
                      ? "selected"
                      : ""
                  }`
                }

                onClick={() => selectAnswer(i)}

              >

                <span className="option-letter">

                  {String.fromCharCode(65 + i)}

                </span>

                <span>{option}</span>

                {answers[index] === i && (
                  <CheckCircle size={20} />
                )}

              </button>

            ))}

          </div>


          <div className="studio-navigation">

            <button

              disabled={index === 0}

              onClick={() => setIndex(index - 1)}

            >

              <ArrowLeft size={18} />
              Previous

            </button>


            <button

              className="studio-primary"

              disabled={
                answers[index] === undefined ||
                (
                  index === questions.length - 1 &&
                  answeredCount !== questions.length
                )
              }

              onClick={nextQuestion}

            >

              {index === questions.length - 1
                ? "Submit quiz"
                : "Next question"}

              <ArrowRight size={18} />

            </button>

          </div>

        </>

      ) : (

        <>

          <div className="quiz-result">

            <Award size={55} />

            <h2>{percentage}%</h2>

            <h3>
              {score} out of {questions.length}
              {" "}correct
            </h3>

            <p>
              Review the explanations and source
              passages to strengthen your understanding.
            </p>

          </div>
          <SaveLearningProgress
  activityId={activityId}
  token={token}
  answers={questions.map(
    (_, i) => answers[i]
  )}
/>


          <div className="quiz-review">

            {questions.map((item, i) => {

              const correct =
                answers[i] === item.correct_index;

              const source = sources.find(
                value =>
                  value.reference ===
                  item.source_reference
              );

              return (

                <article

                  key={i}

                  className={
                    `quiz-review-item ${
                      correct ? "correct" : "incorrect"
                    }`
                  }

                >

                  <div className="quiz-review-heading">

                    {correct
                      ? <CheckCircle size={21} />
                      : <XCircle size={21} />
                    }

                    <strong>

                      {i + 1}. {item.question}

                    </strong>

                  </div>


                  <p>

                    <strong>Your answer:</strong>
                    {" "}{item.options[answers[i]]}

                  </p>


                  <p className="correct-answer">

                    <strong>Correct answer:</strong>
                    {" "}
                    {item.options[item.correct_index]}

                  </p>


                  <p>{item.explanation}</p>


                  {source && (

                    <details className="studio-source">

                      <summary>

                        <BookOpen size={16} />

                        {source.filename}
                        {" · Page "}{source.page}

                      </summary>

                      <p>{source.excerpt}</p>

                    </details>

                  )}

                </article>

              );
            })}

          </div>


          <button

            className="studio-primary quiz-restart"

            onClick={restart}

          >

            <RotateCcw size={18} />

            Try again

          </button>

        </>

      )}

    </section>
  );
}
