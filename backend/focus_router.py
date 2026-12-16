
from datetime import datetime, timedelta
from typing import Literal
from uuid import UUID
from zoneinfo import ZoneInfo

from fastapi import (
    APIRouter,
    Depends,
    HTTPException
)

from pydantic import (
    BaseModel,
    Field,
    model_validator
)

from sqlalchemy import (
    Column,
    Integer,
    BigInteger,
    String,
    DateTime,
    ForeignKey,
    UniqueConstraint,
    CheckConstraint,
    func
)

from sqlalchemy.orm import Session
from sqlalchemy.exc import IntegrityError

from database import Base, get_db


LOCAL_TZ = ZoneInfo("Asia/Kolkata")

MAX_DURATION_MS = 24 * 60 * 60 * 1000


# ==========================================
# DATABASE MODEL
# ==========================================

class FocusMonitorSession(Base):

    __tablename__ = "focus_monitor_sessions"

    id = Column(
        Integer,
        primary_key=True,
        index=True
    )

    student_id = Column(
        Integer,
        ForeignKey(
            "users.id",
            ondelete="CASCADE"
        ),
        nullable=False,
        index=True
    )

    session_key = Column(
        String(36),
        nullable=False
    )

    monitoring_ms = Column(
        BigInteger,
        nullable=False
    )

    phone_visible_ms = Column(
        BigInteger,
        nullable=False
    )

    no_phone_ms = Column(
        BigInteger,
        nullable=False
    )

    unknown_ms = Column(
        BigInteger,
        nullable=False
    )

    warning_count = Column(
        Integer,
        nullable=False,
        default=0
    )

    created_at = Column(
        DateTime(timezone=True),
        server_default=func.now(),
        nullable=False
    )

    __table_args__ = (

        UniqueConstraint(
            "student_id",
            "session_key",
            name="uq_focus_student_session"
        ),

        CheckConstraint(
            "monitoring_ms >= 1000 "
            "AND monitoring_ms <= 86400000",
            name="ck_focus_monitoring_duration"
        ),

        CheckConstraint(
            "phone_visible_ms >= 0 "
            "AND no_phone_ms >= 0 "
            "AND unknown_ms >= 0",
            name="ck_focus_nonnegative"
        ),

        CheckConstraint(
            "phone_visible_ms + no_phone_ms "
            "+ unknown_ms = monitoring_ms",
            name="ck_focus_duration_total"
        ),

        CheckConstraint(
            "warning_count >= 0",
            name="ck_focus_warning_count"
        )

    )


# ==========================================
# REQUEST VALIDATION
# ==========================================

class FocusSessionCreate(BaseModel):

    session_key: UUID

    monitoring_ms: int = Field(
        ge=1000,
        le=MAX_DURATION_MS
    )

    phone_visible_ms: int = Field(
        ge=0,
        le=MAX_DURATION_MS
    )

    no_phone_ms: int = Field(
        ge=0,
        le=MAX_DURATION_MS
    )

    unknown_ms: int = Field(
        ge=0,
        le=MAX_DURATION_MS
    )

    warning_count: int = Field(
        default=0,
        ge=0,
        le=100000
    )


    @model_validator(mode="after")
    def validate_durations(self):

        total = (
            self.phone_visible_ms
            + self.no_phone_ms
            + self.unknown_ms
        )

        if total != self.monitoring_ms:

            raise ValueError(
                "Duration breakdown must equal "
                "total monitoring duration."
            )

        return self


# ==========================================
# RESPONSE FORMAT
# ==========================================

def serialize_session(session):

    total = session.monitoring_ms

    return {

        "id": session.id,

        "session_key": session.session_key,

        "monitoring_ms": total,

        "phone_visible_ms":
            session.phone_visible_ms,

        "no_phone_ms":
            session.no_phone_ms,

        "unknown_ms":
            session.unknown_ms,

        "warning_count":
            session.warning_count,

        "phone_visible_percentage": round(
            session.phone_visible_ms /
            max(total, 1) * 100,
            2
        ),

        "created_at":
            session.created_at.isoformat()

    }


# ==========================================
# CREATE ROUTER
# ==========================================

def build_focus_router(require_student):

    router = APIRouter(
        prefix="/focus",
        tags=["Student Focus Insights"]
    )


    # ======================================
    # SAVE MONITORING SESSION
    # ======================================

    @router.post("/sessions")
    def save_focus_session(

        data: FocusSessionCreate,

        db: Session = Depends(get_db),

        student=Depends(require_student)

    ):

        session_key = str(data.session_key)


        # Prevent duplicate session saves.

        existing = db.query(
            FocusMonitorSession
        ).filter(

            FocusMonitorSession.student_id ==
            student.id,

            FocusMonitorSession.session_key ==
            session_key

        ).first()


        if existing:

            return serialize_session(existing)


        # Create a new private record.

        session = FocusMonitorSession(

            student_id=student.id,

            session_key=session_key,

            monitoring_ms=data.monitoring_ms,

            phone_visible_ms=
                data.phone_visible_ms,

            no_phone_ms=data.no_phone_ms,

            unknown_ms=data.unknown_ms,

            warning_count=data.warning_count

        )


        db.add(session)


        try:

            db.commit()

        except IntegrityError:

            db.rollback()

            existing = db.query(
                FocusMonitorSession
            ).filter(

                FocusMonitorSession.student_id ==
                student.id,

                FocusMonitorSession.session_key ==
                session_key

            ).first()

            if existing:

                return serialize_session(existing)

            raise HTTPException(

                status_code=409,

                detail="Unable to save focus session."

            )


        db.refresh(session)

        return serialize_session(session)


    # ======================================
    # GET PRIVATE SESSION HISTORY
    # ======================================

    @router.get("/sessions")
    def get_focus_sessions(

        db: Session = Depends(get_db),

        student=Depends(require_student)

    ):

        sessions = db.query(
            FocusMonitorSession
        ).filter(

            FocusMonitorSession.student_id ==
            student.id

        ).order_by(

            FocusMonitorSession.created_at.desc()

        ).limit(100).all()


        return [

            serialize_session(session)

            for session in sessions

        ]


    # ======================================
    # GET AGGREGATE FOCUS STATISTICS
    # ======================================

    @router.get("/stats")
    def get_focus_statistics(

        period: Literal[
            "daily",
            "weekly",
            "monthly",
            "all"
        ] = "weekly",

        db: Session = Depends(get_db),

        student=Depends(require_student)

    ):

        now = datetime.now(LOCAL_TZ)

        today = now.date()

        query = db.query(
            FocusMonitorSession
        ).filter(

            FocusMonitorSession.student_id ==
            student.id

        )


        if period != "all":

            if period == "daily":

                start_date = today

            elif period == "weekly":

                start_date = (
                    today - timedelta(days=6)
                )

            else:

                start_date = today.replace(day=1)


            start_datetime = datetime.combine(

                start_date,

                datetime.min.time(),

                tzinfo=LOCAL_TZ

            )


            query = query.filter(

                FocusMonitorSession.created_at >=
                start_datetime

            )


        sessions = query.order_by(

            FocusMonitorSession.created_at.asc()

        ).all()


        # ==================================
        # CALCULATE TOTAL STATISTICS
        # ==================================

        monitoring_ms = sum(

            s.monitoring_ms for s in sessions

        )

        phone_visible_ms = sum(

            s.phone_visible_ms for s in sessions

        )

        no_phone_ms = sum(

            s.no_phone_ms for s in sessions

        )

        unknown_ms = sum(

            s.unknown_ms for s in sessions

        )

        warning_count = sum(

            s.warning_count for s in sessions

        )


        # ==================================
        # GROUP STATISTICS BY DATE
        # ==================================

        daily_totals = {}


        for session in sessions:

            day = (

                session.created_at

                .astimezone(LOCAL_TZ)

                .date()

                .isoformat()

            )


            if day not in daily_totals:

                daily_totals[day] = {

                    "date": day,

                    "monitoring_ms": 0,

                    "phone_visible_ms": 0,

                    "no_phone_ms": 0,

                    "unknown_ms": 0,

                    "warning_count": 0,

                    "sessions": 0

                }


            item = daily_totals[day]


            item["monitoring_ms"] += (
                session.monitoring_ms
            )

            item["phone_visible_ms"] += (
                session.phone_visible_ms
            )

            item["no_phone_ms"] += (
                session.no_phone_ms
            )

            item["unknown_ms"] += (
                session.unknown_ms
            )

            item["warning_count"] += (
                session.warning_count
            )

            item["sessions"] += 1


        # ==================================
        # RETURN STUDENT STATISTICS
        # ==================================

        return {

            "period": period,

            "total_sessions": len(sessions),

            "monitoring_ms": monitoring_ms,

            "phone_visible_ms":
                phone_visible_ms,

            "no_phone_ms":
                no_phone_ms,

            "unknown_ms":
                unknown_ms,

            "warning_count":
                warning_count,

            "phone_visible_percentage": round(

                phone_visible_ms /
                max(monitoring_ms, 1) * 100,

                2

            ),

            "daily_data": list(

                daily_totals.values()

            ),

            "recent_sessions": [

                serialize_session(session)

                for session in reversed(
                    sessions[-10:]
                )

            ]

        }


    # ======================================
    # DELETE A PRIVATE SESSION
    # ======================================

    @router.delete("/sessions/{session_id}")
    def delete_focus_session(

        session_id: int,

        db: Session = Depends(get_db),

        student=Depends(require_student)

    ):

        session = db.query(
            FocusMonitorSession
        ).filter(

            FocusMonitorSession.id ==
            session_id,

            FocusMonitorSession.student_id ==
            student.id

        ).first()


        if not session:

            raise HTTPException(

                status_code=404,

                detail="Focus session not found."

            )


        db.delete(session)

        db.commit()


        return {

            "message":
                "Focus session deleted successfully."

        }


    return router
