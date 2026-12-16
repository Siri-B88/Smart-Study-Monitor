
from uuid import UUID
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException

from sqlalchemy import (
    Column,
    Integer,
    String,
    ForeignKey,
    DateTime,
    JSON,
    UniqueConstraint
)

from sqlalchemy.orm import Session
from sqlalchemy.sql import func
from sqlalchemy.exc import IntegrityError

from pydantic import BaseModel, Field

from database import Base, get_db


# ==========================================
# GENERATED LEARNING ACTIVITIES
# ==========================================

class LearningActivity(Base):

    __tablename__ = "learning_activities"

    id = Column(Integer, primary_key=True)

    student_id = Column(
        Integer,
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
        index=True
    )

    mode = Column(
        String(20),
        nullable=False
    )

    document_name = Column(
        String(255),
        nullable=False
    )

    content = Column(
        JSON,
        nullable=False
    )

    created_at = Column(
        DateTime(timezone=True),
        server_default=func.now()
    )


# ==========================================
# COMPLETED LEARNING ATTEMPTS
# ==========================================

class LearningAttempt(Base):

    __tablename__ = "learning_attempts"

    __table_args__ = (
        UniqueConstraint(
            "student_id",
            "attempt_key",
            name="unique_learning_attempt"
        ),
    )

    id = Column(Integer, primary_key=True)

    student_id = Column(
        Integer,
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
        index=True
    )

    activity_id = Column(
        Integer,
        ForeignKey(
            "learning_activities.id",
            ondelete="CASCADE"
        ),
        nullable=False
    )

    attempt_key = Column(
        String(36),
        nullable=False
    )

    mode = Column(
        String(20),
        nullable=False
    )

    document_name = Column(
        String(255),
        nullable=False
    )

    total = Column(
        Integer,
        nullable=False
    )

    score = Column(
        Integer,
        nullable=False
    )

    answers = Column(
        JSON,
        nullable=False
    )

    created_at = Column(
        DateTime(timezone=True),
        server_default=func.now()
    )


# ==========================================
# REQUEST SCHEMA
# ==========================================

class AttemptRequest(BaseModel):

    activity_id: int

    attempt_key: UUID

    answers: list[int] = Field(
        default_factory=list,
        max_length=5
    )

    understood: list[int] = Field(
        default_factory=list,
        max_length=5
    )


# ==========================================
# SAVE GENERATED AI ACTIVITY
# ==========================================

def save_learning_activity(
    db,
    student_id,
    mode,
    learning_data,
    sources
):

    filenames = list(dict.fromkeys(
        source["filename"]
        for source in sources
    ))

    document_name = (
        filenames[0]
        if len(filenames) == 1
        else "Multiple study documents"
    )

    activity = LearningActivity(
        student_id=student_id,
        mode=mode,
        document_name=document_name[:255],
        content=learning_data
    )

    db.add(activity)
    db.commit()
    db.refresh(activity)

    return activity.id


# ==========================================
# SERIALIZE SAVED ATTEMPT
# ==========================================

def attempt_response(attempt):

    percentage = round(
        attempt.score / attempt.total * 100
    ) if attempt.total else 0

    return {
        "id": attempt.id,
        "mode": attempt.mode,
        "document_name": attempt.document_name,
        "score": attempt.score,
        "total": attempt.total,
        "percentage": percentage,
        "created_at": (
            attempt.created_at.isoformat()
            if attempt.created_at
            else None
        )
    }


# ==========================================
# BUILD LEARNING ROUTER
# ==========================================

def build_learning_router(require_student):

    router = APIRouter(
        prefix="/learning",
        tags=["Learning Analytics"]
    )


    # ======================================
    # 1. SAVE QUIZ OR FLASHCARD ATTEMPT
    # ======================================

    @router.post("/attempts")
    def save_attempt(
        data: AttemptRequest,
        db: Session = Depends(get_db),
        user=Depends(require_student)
    ):

        activity = db.query(
            LearningActivity
        ).filter(
            LearningActivity.id == data.activity_id,
            LearningActivity.student_id == user.id
        ).first()

        if activity is None:

            raise HTTPException(
                status_code=404,
                detail="Learning activity not found"
            )

        attempt_key = str(data.attempt_key)

        existing = db.query(
            LearningAttempt
        ).filter(
            LearningAttempt.student_id == user.id,
            LearningAttempt.attempt_key == attempt_key
        ).first()

        if existing:

            if existing.activity_id != activity.id:

                raise HTTPException(
                    status_code=409,
                    detail="Attempt key already used"
                )

            return attempt_response(existing)


        # ==================================
        # SERVER-SIDE QUIZ SCORING
        # ==================================

        if activity.mode == "quiz":

            questions = activity.content["questions"]

            total = len(questions)

            if len(data.answers) != total:

                raise HTTPException(
                    status_code=400,
                    detail="Answer every quiz question"
                )

            if any(
                answer < 0 or answer > 3
                for answer in data.answers
            ):

                raise HTTPException(
                    status_code=400,
                    detail="Invalid answer option"
                )

            score = sum(
                answer == question["correct_index"]
                for answer, question
                in zip(data.answers, questions)
            )

            saved_answers = data.answers


        # ==================================
        # FLASHCARD REVISION PROGRESS
        # ==================================

        elif activity.mode == "flashcards":

            cards = activity.content["cards"]

            total = len(cards)

            understood = sorted(
                set(data.understood)
            )

            if any(
                index < 0 or index >= total
                for index in understood
            ):

                raise HTTPException(
                    status_code=400,
                    detail="Invalid flashcard index"
                )

            score = len(understood)

            saved_answers = understood

        else:

            raise HTTPException(
                status_code=400,
                detail="Unsupported learning activity"
            )


        # ==================================
        # STORE ATTEMPT IN POSTGRESQL
        # ==================================

        attempt = LearningAttempt(

            student_id=user.id,

            activity_id=activity.id,

            attempt_key=attempt_key,

            mode=activity.mode,

            document_name=activity.document_name,

            total=total,

            score=score,

            answers=saved_answers

        )

        db.add(attempt)

        try:

            db.commit()

        except IntegrityError:

            db.rollback()

            existing = db.query(
                LearningAttempt
            ).filter(
                LearningAttempt.student_id == user.id,
                LearningAttempt.attempt_key == attempt_key
            ).first()

            if (
                existing
                and existing.activity_id == activity.id
            ):

                return attempt_response(existing)

            raise HTTPException(
                status_code=409,
                detail="Unable to save learning attempt"
            )

        db.refresh(attempt)

        return attempt_response(attempt)


    # ======================================
    # 2. GET LEARNING HISTORY
    # ======================================

    @router.get("/attempts")
    def get_attempts(
        db: Session = Depends(get_db),
        user=Depends(require_student)
    ):

        attempts = db.query(
            LearningAttempt
        ).filter(
            LearningAttempt.student_id == user.id
        ).order_by(
            LearningAttempt.id.desc()
        ).limit(50).all()

        return [
            attempt_response(attempt)
            for attempt in attempts
        ]


    # ======================================
    # 3. GET LEARNING ANALYTICS
    # ======================================

    @router.get("/stats")
    def get_learning_stats(
        db: Session = Depends(get_db),
        user=Depends(require_student)
    ):

        attempts = db.query(
            LearningAttempt
        ).filter(
            LearningAttempt.student_id == user.id
        ).order_by(
            LearningAttempt.id.asc()
        ).all()

        quizzes = [
            attempt
            for attempt in attempts
            if attempt.mode == "quiz"
        ]

        flashcards = [
            attempt
            for attempt in attempts
            if attempt.mode == "flashcards"
        ]

        total_questions = sum(
            attempt.total
            for attempt in quizzes
        )

        correct_answers = sum(
            attempt.score
            for attempt in quizzes
        )

        quiz_accuracy = round(
            correct_answers /
            total_questions * 100
        ) if total_questions else 0

        cards_in_saved_sets = sum(
            attempt.total
            for attempt in flashcards
        )

        cards_understood = sum(
            attempt.score
            for attempt in flashcards
        )


        # ==================================
        # DOCUMENT-WISE PERFORMANCE
        # ==================================

        subjects = {}

        for attempt in quizzes:

            name = attempt.document_name

            if name not in subjects:

                subjects[name] = {
                    "correct": 0,
                    "total": 0,
                    "attempts": 0
                }

            subjects[name]["correct"] += attempt.score
            subjects[name]["total"] += attempt.total
            subjects[name]["attempts"] += 1

        document_performance = []

        for name, values in subjects.items():

            accuracy = round(
                values["correct"] /
                values["total"] * 100
            )

            document_performance.append({
                "name": name,
                "accuracy": accuracy,
                "attempts": values["attempts"]
            })


        # ==================================
        # REVISION RECOMMENDATION
        # ==================================

        recommendation = (
            "Complete a practice quiz to discover "
            "which topics you may want to revisit."
        )

        if document_performance:

            weakest = min(
                document_performance,
                key=lambda item: item["accuracy"]
            )

            if weakest["accuracy"] < 70:

                recommendation = (
                    "Consider revisiting "
                    + weakest["name"]
                    + " and reviewing the quiz explanations."
                )

            else:

                recommendation = (
                    "Continue reviewing your notes and "
                    "practising at a comfortable pace."
                )


        # ==================================
        # FINAL ANALYTICS RESPONSE
        # ==================================

        return {

            "quizzes_completed": len(quizzes),

            "total_questions": total_questions,

            "correct_answers": correct_answers,

            "quiz_accuracy": quiz_accuracy,

            "flashcard_sessions": len(flashcards),

            "cards_in_saved_sets": cards_in_saved_sets,

            "cards_understood": cards_understood,

            "document_performance": document_performance,

            "quiz_trend": [
                attempt_response(attempt)
                for attempt in quizzes[-10:]
            ],

            "recent_activity": [
                attempt_response(attempt)
                for attempt in reversed(attempts[-10:])
            ],

            "recommendation": recommendation

        }


    return router
