
from datetime import datetime, timedelta, timezone
from typing import Literal
from uuid import UUID
from zoneinfo import ZoneInfo

from fastapi import APIRouter, Depends, HTTPException

from pydantic import BaseModel, Field, model_validator

from sqlalchemy import (
    Column,
    Integer,
    BigInteger,
    String,
    DateTime,
    ForeignKey,
    UniqueConstraint,
    CheckConstraint
)

from sqlalchemy.orm import Session
from sqlalchemy.sql import func
from sqlalchemy.exc import IntegrityError

from database import Base, get_db
from models import User


# ==========================================
# CONFIGURATION
# ==========================================

IST = ZoneInfo("Asia/Kolkata")

MAX_SESSION_MS = 86400000


# ==========================================
# DATABASE MODEL
# ==========================================

class WebsiteSession(Base):

    __tablename__ = "website_sessions"

    id = Column(
        Integer,
        primary_key=True
    )

    student_id = Column(
        Integer,
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
        index=True
    )

    session_key = Column(
        String(36),
        nullable=False
    )

    total_ms = Column(
        BigInteger,
        nullable=False
    )

    educational_ms = Column(
        BigInteger,
        nullable=False,
        default=0
    )

    entertainment_ms = Column(
        BigInteger,
        nullable=False,
        default=0
    )

    focus_support_ms = Column(
        BigInteger,
        nullable=False,
        default=0
    )

    uncertain_ms = Column(
        BigInteger,
        nullable=False,
        default=0
    )

    created_at = Column(
        DateTime(timezone=True),
        server_default=func.now(),
        nullable=False,
        index=True
    )

    __table_args__ = (

        UniqueConstraint(
            "student_id",
            "session_key",
            name="unique_website_session"
        ),

        CheckConstraint(
            "total_ms BETWEEN 1000 AND 86400000",
            name="valid_website_session_duration"
        ),

        CheckConstraint(
            "educational_ms >= 0 AND "
            "entertainment_ms >= 0 AND "
            "focus_support_ms >= 0 AND "
            "uncertain_ms >= 0",
            name="nonnegative_website_durations"
        ),

        CheckConstraint(
            "total_ms = educational_ms + "
            "entertainment_ms + "
            "focus_support_ms + uncertain_ms",
            name="valid_website_duration_sum"
        ),

    )


# ==========================================
# SESSION REQUEST SCHEMA
# ==========================================

class WebsiteSessionCreate(BaseModel):

    session_key: UUID

    total_ms: int = Field(
        ge=1000,
        le=MAX_SESSION_MS
    )

    educational_ms: int = Field(
        default=0,
        ge=0,
        le=MAX_SESSION_MS
    )

    entertainment_ms: int = Field(
        default=0,
        ge=0,
        le=MAX_SESSION_MS
    )

    focus_support_ms: int = Field(
        default=0,
        ge=0,
        le=MAX_SESSION_MS
    )

    uncertain_ms: int = Field(
        default=0,
        ge=0,
        le=MAX_SESSION_MS
    )

    @model_validator(mode="after")
    def validate_durations(self):

        calculated_total = (

            self.educational_ms +

            self.entertainment_ms +

            self.focus_support_ms +

            self.uncertain_ms

        )

        if calculated_total != self.total_ms:

            raise ValueError(
                "Category durations must equal total_ms"
            )

        return self


# ==========================================
# SERIALIZE DATABASE RECORD
# ==========================================

def serialize_session(session):

    return {

        "id": session.id,

        "session_key": session.session_key,

        "total_ms": session.total_ms,

        "educational_ms": session.educational_ms,

        "entertainment_ms":
            session.entertainment_ms,

        "focus_support_ms":
            session.focus_support_ms,

        "uncertain_ms": session.uncertain_ms,

        "educational_percentage": round(

            session.educational_ms
            / session.total_ms * 100,

            2

        ),

        "created_at":
            session.created_at.isoformat()

    }


# ==========================================
# SAVE A SESSION
# ==========================================

def save_session(payload, student, db):

    session_key = str(payload.session_key)

    existing = db.query(
        WebsiteSession
    ).filter(

        WebsiteSession.student_id == student.id,

        WebsiteSession.session_key == session_key

    ).first()

    if existing:

        return {

            "message": "Session already saved",

            "session": serialize_session(existing)

        }

    record = WebsiteSession(

        student_id=student.id,

        session_key=session_key,

        total_ms=payload.total_ms,

        educational_ms=payload.educational_ms,

        entertainment_ms=payload.entertainment_ms,

        focus_support_ms=payload.focus_support_ms,

        uncertain_ms=payload.uncertain_ms

    )

    db.add(record)

    try:

        db.commit()

        db.refresh(record)

    except IntegrityError:

        db.rollback()

        existing = db.query(
            WebsiteSession
        ).filter(

            WebsiteSession.student_id == student.id,

            WebsiteSession.session_key == session_key

        ).first()

        if existing:

            return {

                "message": "Session already saved",

                "session": serialize_session(existing)

            }

        raise HTTPException(

            status_code=409,

            detail="Unable to save session"

        )

    return {

        "message": "Website session saved successfully",

        "session": serialize_session(record)

    }


# ==========================================
# STUDENT DASHBOARD ROUTER
# ==========================================

def build_website_sessions_router(require_student):

    router = APIRouter(

        prefix="/website",

        tags=["Website Activity Sessions"]

    )


    # ======================================
    # SAVE PERSONAL SESSION
    # ======================================

    @router.post("/sessions")
    def create_session(

        payload: WebsiteSessionCreate,

        db: Session = Depends(get_db),

        student: User = Depends(require_student)

    ):

        return save_session(
            payload,
            student,
            db
        )


    # ======================================
    # GET SAVED SESSION HISTORY
    # ======================================

    @router.get("/sessions")
    def get_sessions(

        db: Session = Depends(get_db),

        student: User = Depends(require_student)

    ):

        records = db.query(
            WebsiteSession
        ).filter(

            WebsiteSession.student_id == student.id

        ).order_by(

            WebsiteSession.created_at.desc()

        ).limit(100).all()

        return [

            serialize_session(record)

            for record in records

        ]


    # ======================================
    # GET WEBSITE ACTIVITY ANALYTICS
    # ======================================

    @router.get("/stats")
    def get_statistics(

        period: Literal[
            "daily",
            "weekly",
            "monthly",
            "all"
        ] = "weekly",

        db: Session = Depends(get_db),

        student: User = Depends(require_student)

    ):

        now = datetime.now(IST)

        today = now.date()

        query = db.query(
            WebsiteSession
        ).filter(

            WebsiteSession.student_id == student.id,

            WebsiteSession.created_at <= now

        )

        if period == "daily":

            start_date = today

        elif period == "weekly":

            start_date = today - timedelta(days=6)

        elif period == "monthly":

            start_date = today.replace(day=1)

        else:

            start_date = None

        if start_date is not None:

            start = datetime.combine(

                start_date,

                datetime.min.time(),

                tzinfo=IST

            )

            query = query.filter(

                WebsiteSession.created_at >= start

            )

        records = query.order_by(

            WebsiteSession.created_at.desc()

        ).all()


        # ==================================
        # CALCULATE TOTALS
        # ==================================

        total_ms = sum(

            record.total_ms

            for record in records

        )

        educational_ms = sum(

            record.educational_ms

            for record in records

        )

        entertainment_ms = sum(

            record.entertainment_ms

            for record in records

        )

        focus_support_ms = sum(

            record.focus_support_ms

            for record in records

        )

        uncertain_ms = sum(

            record.uncertain_ms

            for record in records

        )


        # ==================================
        # GROUP DATA BY DATE
        # ==================================

        daily_data = {}

        for record in records:

            day = record.created_at.astimezone(

                IST

            ).date().isoformat()

            if day not in daily_data:

                daily_data[day] = {

                    "date": day,

                    "total_ms": 0,

                    "educational_ms": 0,

                    "entertainment_ms": 0,

                    "focus_support_ms": 0,

                    "uncertain_ms": 0,

                    "sessions": 0

                }

            item = daily_data[day]

            item["total_ms"] += record.total_ms

            item["educational_ms"] += (
                record.educational_ms
            )

            item["entertainment_ms"] += (
                record.entertainment_ms
            )

            item["focus_support_ms"] += (
                record.focus_support_ms
            )

            item["uncertain_ms"] += (
                record.uncertain_ms
            )

            item["sessions"] += 1


        return {

            "period": period,

            "total_sessions": len(records),

            "total_ms": total_ms,

            "educational_ms": educational_ms,

            "entertainment_ms": entertainment_ms,

            "focus_support_ms": focus_support_ms,

            "uncertain_ms": uncertain_ms,

            "educational_percentage": round(

                educational_ms / total_ms * 100

                if total_ms else 0,

                2

            ),

            "daily_data": sorted(

                daily_data.values(),

                key=lambda item: item["date"]

            ),

            "recent_sessions": [

                serialize_session(record)

                for record in records[:10]

            ]

        }


    # ======================================
    # DELETE OWN SESSION
    # ======================================

    @router.delete("/sessions/{session_id}")
    def delete_session(

        session_id: int,

        db: Session = Depends(get_db),

        student: User = Depends(require_student)

    ):

        record = db.query(

            WebsiteSession

        ).filter(

            WebsiteSession.id == session_id,

            WebsiteSession.student_id == student.id

        ).first()

        if record is None:

            raise HTTPException(

                status_code=404,

                detail="Session not found"

            )

        db.delete(record)

        db.commit()

        return {

            "message": "Website session deleted"

        }

    return router


# ==========================================
# EXTENSION SESSION SAVE ROUTER
# ==========================================

def build_extension_sessions_router(
    require_extension_student
):

    router = APIRouter(

        prefix="/extension/website",

        tags=["Extension Session Storage"]

    )

    @router.post("/sessions")
    def create_extension_session(

        payload: WebsiteSessionCreate,

        db: Session = Depends(get_db),

        student: User = Depends(
            require_extension_student
        )

    ):

        return save_session(
            payload,
            student,
            db
        )

    return router
