
from datetime import date, datetime, time, timedelta
from typing import Literal
from zoneinfo import ZoneInfo

from fastapi import (
    APIRouter,
    Depends,
    HTTPException
)

from sqlalchemy import func
from sqlalchemy.orm import Session

from database import get_db
from models import StudySession, ParentStudentLink


LOCAL_TZ = ZoneInfo("Asia/Kolkata")


# ==========================================
# PARENT REPORTS ROUTER
# ==========================================

def build_parent_reports_router(require_parent):

    router = APIRouter(
        prefix="/parent",
        tags=["Parent Reports"]
    )

    @router.get("/students/{student_id}/report")
    def student_report(

        student_id: int,

        period: Literal[
            "daily",
            "weekly",
            "monthly",
            "custom",
            "all"
        ] = "weekly",

        start_date: date | None = None,

        end_date: date | None = None,

        db: Session = Depends(get_db),

        parent=Depends(require_parent)

    ):

        # ==================================
        # VERIFY STUDENT SHARING PERMISSION
        # ==================================

        link = db.query(
            ParentStudentLink
        ).filter(
            ParentStudentLink.parent_id == parent.id,
            ParentStudentLink.student_id == student_id,
            ParentStudentLink.active == True
        ).first()

        if not link:

            raise HTTPException(
                status_code=403,
                detail="Study progress sharing is not authorized"
            )


        # ==================================
        # SELECT REPORT PERIOD
        # ==================================

        today = datetime.now(LOCAL_TZ).date()

        if period == "daily":

            start = today
            end = today

        elif period == "weekly":

            start = today - timedelta(days=6)
            end = today

        elif period == "monthly":

            start = today.replace(day=1)
            end = today

        elif period == "all":

            # Find the earliest completed study session.

            first_session = db.query(
                func.min(StudySession.completed_at)
            ).filter(
                StudySession.student_id == student_id,
                StudySession.completed_at <= datetime.now(LOCAL_TZ)
            ).scalar()

            if first_session:

                start = (
                    first_session
                    .astimezone(LOCAL_TZ)
                    .date()
                )

            else:

                start = today

            end = today

        else:

            # Custom date range.

            if not start_date or not end_date:

                raise HTTPException(
                    status_code=400,
                    detail="Select both start and end dates"
                )

            start = start_date
            end = end_date


        # ==================================
        # VALIDATE DATE RANGE
        # ==================================

        if start > end or end > today:

            raise HTTPException(
                status_code=400,
                detail="Invalid report date range"
            )

        total_days = (end - start).days + 1

        # Restrict custom reports, not All time reports.

        if period != "all" and total_days > 366:

            raise HTTPException(
                status_code=400,
                detail="Maximum report range is 366 days"
            )


        # ==================================
        # QUERY DATABASE
        # ==================================

        start_datetime = datetime.combine(
            start,
            time.min,
            tzinfo=LOCAL_TZ
        )

        end_datetime = datetime.combine(
            end + timedelta(days=1),
            time.min,
            tzinfo=LOCAL_TZ
        )

        sessions = db.query(
            StudySession
        ).filter(
            StudySession.student_id == student_id,
            StudySession.completed_at >= start_datetime,
            StudySession.completed_at < end_datetime,
            StudySession.completed_at <= datetime.now(LOCAL_TZ)
        ).all()


        # ==================================
        # GROUP STUDY DURATION AND SESSION
        # FREQUENCY BY DAY
        # ==================================

        daily_totals = {}

        daily_session_counts = {}


        for session in sessions:

            study_date = (
                session.completed_at
                .astimezone(LOCAL_TZ)
                .date()
            )

            daily_totals[study_date] = (
                daily_totals.get(study_date, 0)
                + session.duration_seconds
            )

            daily_session_counts[study_date] = (
                daily_session_counts.get(study_date, 0)
                + 1
            )


        # ==================================
        # GENERATE CHART DATA
        # ==================================

        chart_data = []

        # For very long All time reports, show only
        # active days to avoid oversized charts.

        if period == "all" and total_days > 366:

            chart_days = sorted(daily_totals.keys())

        else:

            chart_days = [
                start + timedelta(days=index)
                for index in range(total_days)
            ]


        for day in chart_days:

            seconds = daily_totals.get(day, 0)

            session_count = daily_session_counts.get(
                day,
                0
            )

            chart_data.append({

                "date": day.isoformat(),

                "label": day.strftime("%d %b"),

                "seconds": seconds,

                "minutes": round(
                    seconds / 60,
                    2
                ),

                "sessions": session_count

            })


        # ==================================
        # CALCULATE AGGREGATE STATISTICS
        # ==================================

        total_seconds = sum(
            daily_totals.values()
        )

        total_sessions = len(sessions)

        active_days = len(daily_session_counts)


        consistency = round(
            active_days / total_days * 100,
            1
        )


        average_daily_minutes = round(
            total_seconds / 60 / total_days,
            1
        )


        average_session_minutes = (
            round(
                total_seconds / 60 / total_sessions,
                1
            )
            if total_sessions else 0
        )


        average_session_seconds = (
            round(total_seconds / total_sessions)
            if total_sessions else 0
        )


        average_daily_seconds = round(
            total_seconds / total_days
        )


        # ==================================
        # SUPPORTIVE RECOMMENDATIONS
        # ==================================

        if total_sessions == 0:

            recommendation = (
                "No completed focus sessions are recorded "
                "for this period. Encourage the student "
                "to choose a comfortable study routine."
            )

        else:

            recommendation = (
                "Recognize the student's effort and encourage "
                "regular breaks, independent learning and "
                "a balanced study routine."
            )


        # ==================================
        # RETURN COMPLETE REPORT
        # ==================================

        return {

            "student_id": student_id,

            "period": period,

            "start_date": start.isoformat(),

            "end_date": end.isoformat(),

            "total_seconds": total_seconds,

            "total_minutes": round(
                total_seconds / 60,
                1
            ),

            "total_sessions": total_sessions,

            "active_days": active_days,

            "total_days": total_days,

            "average_daily_minutes":
                average_daily_minutes,

            "average_session_minutes":
                average_session_minutes,

            "average_daily_seconds":
                average_daily_seconds,

            "average_session_seconds":
                average_session_seconds,

            "consistency": consistency,

            "chart_data": chart_data,

            "recommendation": recommendation

        }


    return router
