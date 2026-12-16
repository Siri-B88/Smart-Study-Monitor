
from datetime import date, datetime
from zoneinfo import ZoneInfo

from fastapi import APIRouter, Depends, HTTPException

from pydantic import BaseModel, Field, model_validator

from sqlalchemy import (
    Column,
    Integer,
    Date,
    DateTime,
    ForeignKey,
    Boolean,
    CheckConstraint,
    func
)

from sqlalchemy.orm import Session
from sqlalchemy.exc import SQLAlchemyError

from database import Base, get_db

from models import ParentStudentLink, User


LOCAL_TZ = ZoneInfo("Asia/Kolkata")


# ==========================================
# DATABASE MODEL
# ==========================================

class SharedLearningReport(Base):

    __tablename__ = "shared_learning_reports"

    id = Column(
        Integer,
        primary_key=True,
        index=True
    )

    student_id = Column(
        Integer,
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
        index=True
    )

    parent_id = Column(
        Integer,
        ForeignKey("users.id", ondelete="CASCADE"),
        nullable=False,
        index=True
    )

    start_date = Column(
        Date,
        nullable=False
    )

    end_date = Column(
        Date,
        nullable=False
    )

    educational_minutes = Column(
        Integer,
        default=0,
        nullable=False
    )

    entertainment_minutes = Column(
        Integer,
        default=0,
        nullable=False
    )

    focus_support_minutes = Column(
        Integer,
        default=0,
        nullable=False
    )

    uncertain_minutes = Column(
        Integer,
        default=0,
        nullable=False
    )

    active = Column(
        Boolean,
        default=False,
        nullable=False
    )

    created_at = Column(
        DateTime(timezone=True),
        server_default=func.now(),
        nullable=False
    )

    __table_args__ = (

        CheckConstraint(
            "educational_minutes >= 0",
            name="shared_educational_nonnegative"
        ),

        CheckConstraint(
            "entertainment_minutes >= 0",
            name="shared_entertainment_nonnegative"
        ),

        CheckConstraint(
            "focus_support_minutes >= 0",
            name="shared_focus_nonnegative"
        ),

        CheckConstraint(
            "uncertain_minutes >= 0",
            name="shared_uncertain_nonnegative"
        ),

        CheckConstraint(
            "end_date >= start_date",
            name="shared_valid_date_range"
        ),

    )


# ==========================================
# REQUEST VALIDATION
# ==========================================

class SharedLearningSummary(BaseModel):

    parent_id: int = Field(gt=0)

    start_date: date

    end_date: date

    educational_minutes: int = Field(
        default=0,
        ge=0,
        le=527040
    )

    entertainment_minutes: int = Field(
        default=0,
        ge=0,
        le=527040
    )

    focus_support_minutes: int = Field(
        default=0,
        ge=0,
        le=527040
    )

    uncertain_minutes: int = Field(
        default=0,
        ge=0,
        le=527040
    )

    @model_validator(mode="after")
    def validate_summary(self):

        today = datetime.now(LOCAL_TZ).date()

        if self.start_date > self.end_date:

            raise ValueError(
                "Invalid date range"
            )

        if self.end_date > today:

            raise ValueError(
                "Future dates are not allowed"
            )

        number_of_days = (
            self.end_date - self.start_date
        ).days + 1

        if number_of_days > 366:

            raise ValueError(
                "Maximum summary period is 366 days"
            )

        total_minutes = (
            self.educational_minutes
            + self.entertainment_minutes
            + self.focus_support_minutes
            + self.uncertain_minutes
        )

        if total_minutes > number_of_days * 1440:

            raise ValueError(
                "Total duration exceeds the selected period"
            )

        return self


# ==========================================
# SERIALIZE LEARNING REPORT
# ==========================================

def serialize_learning_report(report):

    return {

        "id": report.id,

        "student_id": report.student_id,

        "parent_id": report.parent_id,

        "start_date":
            report.start_date.isoformat(),

        "end_date":
            report.end_date.isoformat(),

        "educational_minutes":
            report.educational_minutes,

        "entertainment_minutes":
            report.entertainment_minutes,

        "focus_support_minutes":
            report.focus_support_minutes,

        "uncertain_minutes":
            report.uncertain_minutes,

        "total_minutes": (
            report.educational_minutes
            + report.entertainment_minutes
            + report.focus_support_minutes
            + report.uncertain_minutes
        ),

        "active": report.active,

        "source": "student_prepared",

        "created_at": (
            report.created_at.isoformat()
            if report.created_at
            else None
        )

    }


# ==========================================
# STUDENT LEARNING SUMMARY ROUTER
# ==========================================

def build_student_shared_learning_router(
    require_student
):

    router = APIRouter(

        prefix="/student/shared-learning",

        tags=["Student Learning Summaries"]

    )


    # ======================================
    # GET LINKED PARENTS FOR RECIPIENT CHOICE
    # ======================================

    @router.get("/parents")
    def get_summary_recipients(
        db: Session = Depends(get_db),
        student=Depends(require_student)
    ):

        records = db.query(

            ParentStudentLink,
            User

        ).join(

            User,
            User.id == ParentStudentLink.parent_id

        ).filter(

            ParentStudentLink.student_id
            == student.id,

            ParentStudentLink.active.is_(True),

            User.role == "parent"

        ).all()

        return [

            {
                "parent_id": parent.id,
                "name": parent.name
            }

            for link, parent in records

        ]


    # ======================================
    # GET PERSONAL PREPARED SUMMARIES
    # ======================================

    @router.get("")
    def get_my_summaries(
        db: Session = Depends(get_db),
        student=Depends(require_student)
    ):

        reports = db.query(

            SharedLearningReport

        ).filter(

            SharedLearningReport.student_id
            == student.id

        ).order_by(

            SharedLearningReport.created_at.desc(),

            SharedLearningReport.id.desc()

        ).limit(100).all()

        return [

            serialize_learning_report(report)

            for report in reports

        ]


    # ======================================
    # PREPARE A PRIVATE LEARNING SUMMARY
    # ======================================

    @router.post("", status_code=201)
    def prepare_summary(

        payload: SharedLearningSummary,

        db: Session = Depends(get_db),

        student=Depends(require_student)

    ):

        # Verify the selected recipient.

        link = db.query(

            ParentStudentLink

        ).filter(

            ParentStudentLink.student_id
            == student.id,

            ParentStudentLink.parent_id
            == payload.parent_id,

            ParentStudentLink.active.is_(True)

        ).first()

        if not link:

            raise HTTPException(
                status_code=403,
                detail="Selected parent is not linked"
            )

        parent = db.get(
            User,
            payload.parent_id
        )

        if not parent or parent.role != "parent":

            raise HTTPException(
                status_code=400,
                detail="Parent account unavailable"
            )


        # Save only manually prepared values.
        # Do not retrieve private browsing records.

        report = SharedLearningReport(

            student_id=student.id,

            parent_id=payload.parent_id,

            start_date=payload.start_date,

            end_date=payload.end_date,

            educational_minutes=(
                payload.educational_minutes
            ),

            entertainment_minutes=(
                payload.entertainment_minutes
            ),

            focus_support_minutes=(
                payload.focus_support_minutes
            ),

            uncertain_minutes=(
                payload.uncertain_minutes
            ),

            active=False

        )

        db.add(report)

        try:

            db.commit()

            db.refresh(report)

        except SQLAlchemyError:

            db.rollback()

            raise HTTPException(
                status_code=500,
                detail="Unable to save summary"
            )

        return {

            "message":
                "Private learning summary prepared",

            "report":
                serialize_learning_report(report)

        }


    # ======================================
    # DELETE PERSONAL PREPARED SUMMARY
    # ======================================

    @router.delete("/{report_id}")
    def delete_summary(

        report_id: int,

        db: Session = Depends(get_db),

        student=Depends(require_student)

    ):

        report = db.query(

            SharedLearningReport

        ).filter(

            SharedLearningReport.id
            == report_id,

            SharedLearningReport.student_id
            == student.id

        ).first()

        if not report:

            raise HTTPException(
                status_code=404,
                detail="Summary not found"
            )

        db.delete(report)

        try:

            db.commit()

        except SQLAlchemyError:

            db.rollback()

            raise HTTPException(
                status_code=500,
                detail="Unable to delete summary"
            )

        return {

            "message":
                "Summary deleted successfully"

        }


    return router
