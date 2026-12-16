from datetime import datetime, timedelta
from typing import Literal
from zoneinfo import ZoneInfo

from fastapi import APIRouter, Depends

LOCAL_TZ = ZoneInfo("Asia/Kolkata")


# ==========================================
# SYNTHETIC DEMONSTRATION RECORDS
# ==========================================

def generate_demo_sessions():

    today = datetime.now(LOCAL_TZ).date()

    return [
        {
            "id": 1,
            "date": today,
            "monitoring_ms": 60000,
            "phone_visible_ms": 20000,
            "no_phone_ms": 30000,
            "unknown_ms": 10000,
            "warning_count": 3
        },
        {
            "id": 2,
            "date": today - timedelta(days=1),
            "monitoring_ms": 57448,
            "phone_visible_ms": 14020,
            "no_phone_ms": 28446,
            "unknown_ms": 14982,
            "warning_count": 2
        },
        {
            "id": 3,
            "date": today - timedelta(days=2),
            "monitoring_ms": 52000,
            "phone_visible_ms": 21000,
            "no_phone_ms": 21000,
            "unknown_ms": 10000,
            "warning_count": 2
        }
    ]


# ==========================================
# DEMONSTRATION ROUTER
# ==========================================

def build_demo_focus_router(require_parent):

    router = APIRouter(
        prefix="/parent/demo-focus",
        tags=["Demo Focus History"]
    )

    @router.get("/stats")
    def get_demo_statistics(

        period: Literal[
            "daily",
            "weekly",
            "monthly",
            "all"
        ] = "weekly",

        parent=Depends(require_parent)

    ):

        today = datetime.now(LOCAL_TZ).date()

        sessions = generate_demo_sessions()

        # ==================================
        # DATE FILTERS
        # ==================================

        if period == "daily":

            sessions = [
                item for item in sessions
                if item["date"] == today
            ]

        elif period == "weekly":

            start = today - timedelta(days=6)

            sessions = [
                item for item in sessions
                if start <= item["date"] <= today
            ]

        elif period == "monthly":

            start = today.replace(day=1)

            sessions = [
                item for item in sessions
                if start <= item["date"] <= today
            ]

        # ==================================
        # CALCULATE ALL SIX PARAMETERS
        # ==================================

        return {

            "demo": True,

            "period": period,

            "total_sessions": len(sessions),

            "monitoring_ms": sum(
                item["monitoring_ms"]
                for item in sessions
            ),

            "phone_visible_ms": sum(
                item["phone_visible_ms"]
                for item in sessions
            ),

            "no_phone_ms": sum(
                item["no_phone_ms"]
                for item in sessions
            ),

            "unknown_ms": sum(
                item["unknown_ms"]
                for item in sessions
            ),

            "warning_count": sum(
                item["warning_count"]
                for item in sessions
            )

        }

    return router