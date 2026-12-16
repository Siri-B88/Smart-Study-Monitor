
from datetime import datetime, timezone, timedelta
from zoneinfo import ZoneInfo

import jwt
import secrets
import hashlib

from fastapi import (
    FastAPI,
    Depends,
    HTTPException,
    UploadFile,
    File
)

from fastapi.concurrency import run_in_threadpool

from fastapi.middleware.cors import CORSMiddleware

from fastapi.security import (
    HTTPBearer,
    HTTPAuthorizationCredentials
)

from sqlalchemy import text

from sqlalchemy.orm import Session

from sqlalchemy.exc import IntegrityError

from database import engine, Base, get_db


# ==========================================
# DATABASE MODELS
# ==========================================

from models import (
    User,
    Task,
    StudySession,
    ParentInvitation,
    ParentStudentLink
)


# ==========================================
# PYDANTIC SCHEMAS
# ==========================================

from schemas import (
    UserRegister,
    UserLogin,
    UserResponse,
    TaskCreate,
    TaskUpdate,
    TaskResponse,
    StudySessionCreate,
    StudySessionResponse,
    ParentLinkRequest
)


# ==========================================
# AUTHENTICATION
# ==========================================

from auth import (
    hash_password,
    verify_password,
    create_access_token,
    decode_access_token
)


# ==========================================
# EXISTING ROUTERS
# ==========================================

from library_router import build_library_router

from rag_router import build_rag_router

from learning_router import build_learning_router

from parent_reports import build_parent_reports_router

from focus_router import build_focus_router

from website_router import build_website_router

from demo_focus_router import build_demo_focus_router


# ==========================================
# STUDY REFLECTIONS
# ==========================================

from study_reflections import (
    StudyReflection,
    build_reflections_router
)


# ==========================================
# EXTENSION AUTHORIZATION
# ==========================================

from extension_auth import (
    ExtensionAuthorization,
    build_extension_auth_router,
    require_extension_student
)


# ==========================================
# WEBSITE SESSION STORAGE
# ==========================================

from website_sessions import (
    WebsiteSession,
    build_website_sessions_router,
    build_extension_sessions_router
)


# ==========================================
# STUDENT LEARNING SUMMARIES
# ==========================================

from shared_learning import (
    SharedLearningReport,
    build_student_shared_learning_router
)


# ==========================================
# CREATE DATABASE TABLES
# ==========================================

Base.metadata.create_all(bind=engine)


# ==========================================
# FASTAPI APPLICATION
# ==========================================

app = FastAPI(
    title="Smart Study API",
    version="1.0.0"
)


# ==========================================
# CORS CONFIGURATION
# ==========================================

app.add_middleware(

    CORSMiddleware,

    allow_origins=[
        "http://localhost:5173"
    ],

    allow_credentials=True,

    allow_methods=["*"],

    allow_headers=["*"]

)


security = HTTPBearer()


LOCAL_TZ = ZoneInfo("Asia/Kolkata")


# ==========================================
# HOME ENDPOINT
# ==========================================

@app.get("/")
def home():

    return {

        "message": "Smart Study Backend",

        "status": "running"

    }


# ==========================================
# DATABASE HEALTH CHECK
# ==========================================

@app.get("/health/db")
def database_health():

    try:

        with engine.connect() as connection:

            connection.execute(
                text("SELECT 1")
            )

        return {

            "database": "PostgreSQL",

            "status": "connected"

        }

    except Exception:

        raise HTTPException(

            status_code=503,

            detail="Database connection failed"

        )


# ==========================================
# USER REGISTRATION
# ==========================================

@app.post(
    "/auth/register",
    response_model=UserResponse,
    status_code=201
)
def register(

    data: UserRegister,

    db: Session = Depends(get_db)

):

    email = data.email.lower()

    name = data.name.strip()

    if len(name) < 2:

        raise HTTPException(

            status_code=422,

            detail="Please enter a valid name"

        )


    existing_user = db.query(User).filter(

        User.email == email

    ).first()


    if existing_user:

        raise HTTPException(

            status_code=409,

            detail="Unable to register with this email"

        )


    user = User(

        name=name,

        email=email,

        password_hash=hash_password(
            data.password
        ),

        role=data.role

    )


    db.add(user)

    try:

        db.commit()

    except IntegrityError:

        db.rollback()

        raise HTTPException(

            status_code=409,

            detail="Unable to register with this email"

        )


    db.refresh(user)

    return user


# ==========================================
# USER LOGIN
# ==========================================

@app.post("/auth/login")
def login(

    data: UserLogin,

    db: Session = Depends(get_db)

):

    user = db.query(User).filter(

        User.email == data.email.lower()

    ).first()


    if (

        not user

        or not verify_password(
            data.password,
            user.password_hash
        )

        or user.role != data.role

    ):

        raise HTTPException(

            status_code=401,

            detail="Invalid email, password or role"

        )


    token = create_access_token(user.id)


    return {

        "access_token": token,

        "token_type": "bearer",

        "user": {

            "id": user.id,

            "name": user.name,

            "email": user.email,

            "role": user.role

        }

    }


# ==========================================
# CURRENT AUTHENTICATED USER
# ==========================================

def get_current_user(

    credentials: HTTPAuthorizationCredentials
        = Depends(security),

    db: Session = Depends(get_db)

):

    try:

        payload = decode_access_token(

            credentials.credentials

        )

        user_id = int(payload["sub"])

    except (
        jwt.InvalidTokenError,
        ValueError,
        KeyError,
        TypeError
    ):

        raise HTTPException(

            status_code=401,

            detail="Invalid or expired token"

        )


    user = db.get(User, user_id)

    if not user:

        raise HTTPException(

            status_code=401,

            detail="User not found"

        )

    return user


# ==========================================
# USER PROFILE
# ==========================================

@app.get(
    "/auth/me",
    response_model=UserResponse
)
def profile(

    user: User = Depends(get_current_user)

):

    return user


# ==========================================
# STUDENT ROLE VERIFICATION
# ==========================================

def require_student(

    user: User = Depends(get_current_user)

):

    if user.role != "student":

        raise HTTPException(

            status_code=403,

            detail="Student access required"

        )

    return user


# ==========================================
# PARENT ROLE VERIFICATION
# ==========================================

def require_parent(

    user: User = Depends(get_current_user)

):

    if user.role != "parent":

        raise HTTPException(

            status_code=403,

            detail="Parent access required"

        )

    return user


# ==========================================
# CREATE TASK
# ==========================================

@app.post(
    "/tasks",
    response_model=TaskResponse,
    status_code=201
)
def create_task(

    data: TaskCreate,

    db: Session = Depends(get_db),

    user: User = Depends(require_student)

):

    title = data.title.strip()

    if not title:

        raise HTTPException(

            status_code=422,

            detail="Task cannot be empty"

        )


    task = Task(

        student_id=user.id,

        title=title,

        completed=False

    )


    db.add(task)

    db.commit()

    db.refresh(task)

    return task


# ==========================================
# GET ALL STUDENT TASKS
# ==========================================

@app.get(
    "/tasks",
    response_model=list[TaskResponse]
)
def get_tasks(

    db: Session = Depends(get_db),

    user: User = Depends(require_student)

):

    return db.query(Task).filter(

        Task.student_id == user.id

    ).order_by(

        Task.created_at.desc()

    ).all()


# ==========================================
# UPDATE TASK COMPLETION
# ==========================================

@app.patch(
    "/tasks/{task_id}",
    response_model=TaskResponse
)
def update_task(

    task_id: int,

    data: TaskUpdate,

    db: Session = Depends(get_db),

    user: User = Depends(require_student)

):

    task = db.query(Task).filter(

        Task.id == task_id,

        Task.student_id == user.id

    ).first()


    if not task:

        raise HTTPException(

            status_code=404,

            detail="Task not found"

        )


    if task.completed != data.completed:

        task.completed = data.completed

        task.completed_at = (

            datetime.now(timezone.utc)

            if data.completed

            else None

        )


    db.commit()

    db.refresh(task)

    return task


# ==========================================
# DELETE TASK
# ==========================================

@app.delete("/tasks/{task_id}")
def delete_task(

    task_id: int,

    db: Session = Depends(get_db),

    user: User = Depends(require_student)

):

    task = db.query(Task).filter(

        Task.id == task_id,

        Task.student_id == user.id

    ).first()


    if not task:

        raise HTTPException(

            status_code=404,

            detail="Task not found"

        )


    db.delete(task)

    db.commit()


    return {

        "message": "Task deleted successfully"

    }


# ==========================================
# SAVE COMPLETED STUDY SESSION
# ==========================================

@app.post(
    "/study/sessions",
    response_model=StudySessionResponse
)
def save_study_session(

    data: StudySessionCreate,

    db: Session = Depends(get_db),

    user: User = Depends(require_student)

):

    key = str(data.session_key)


    existing = db.query(StudySession).filter(

        StudySession.student_id == user.id,

        StudySession.session_key == key

    ).first()


    if existing:

        return existing


    session = StudySession(

        student_id=user.id,

        session_key=key,

        duration_seconds=data.duration_seconds

    )


    db.add(session)


    try:

        db.commit()

    except IntegrityError:

        db.rollback()


        existing = db.query(StudySession).filter(

            StudySession.student_id == user.id,

            StudySession.session_key == key

        ).first()


        if existing:

            return existing


        raise HTTPException(

            status_code=409,

            detail="Unable to save session"

        )


    db.refresh(session)

    return session


# ==========================================
# RETRIEVE STUDY HISTORY
# ==========================================

@app.get(
    "/study/sessions",
    response_model=list[StudySessionResponse]
)
def study_history(

    db: Session = Depends(get_db),

    user: User = Depends(require_student)

):

    return db.query(StudySession).filter(

        StudySession.student_id == user.id

    ).order_by(

        StudySession.completed_at.desc()

    ).limit(100).all()


# ==========================================
# DAILY AND WEEKLY STUDY STATISTICS
# ==========================================

@app.get("/study/stats")
def study_statistics(

    db: Session = Depends(get_db),

    user: User = Depends(require_student)

):

    today = datetime.now(LOCAL_TZ).date()


    sessions = db.query(StudySession).filter(

        StudySession.student_id == user.id

    ).all()


    daily_totals = {}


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


    weekly_data = []


    for i in range(6, -1, -1):

        day = today - timedelta(days=i)


        weekly_data.append({

            "date": day.isoformat(),

            "day": day.strftime("%a"),

            "minutes": round(

                daily_totals.get(day, 0) / 60,

                1

            )

        })


    # ======================================
    # STUDY STREAK
    # ======================================

    streak = 0

    current_day = today


    if current_day not in daily_totals:

        current_day -= timedelta(days=1)


    while current_day in daily_totals:

        streak += 1

        current_day -= timedelta(days=1)


    return {

        "today_seconds":
            daily_totals.get(today, 0),

        "total_sessions":
            len(sessions),

        "weekly_minutes": round(

            sum(

                daily_totals.get(

                    today - timedelta(days=i),

                    0

                )

                for i in range(7)

            ) / 60,

            1

        ),

        "streak": streak,

        "weekly_data": weekly_data

    }


# ==========================================
# STUDENT GAMIFICATION
# ==========================================

@app.get("/student/gamification")
def get_gamification(

    db: Session = Depends(get_db),

    user: User = Depends(require_student)

):

    completed_tasks = db.query(Task).filter(

        Task.student_id == user.id,

        Task.completed.is_(True)

    ).count()


    sessions = db.query(StudySession).filter(

        StudySession.student_id == user.id

    ).all()


    study_days = {

        session.completed_at

        .astimezone(LOCAL_TZ)

        .date()

        for session in sessions

    }


    total_sessions = len(sessions)


    # EXPERIENCE POINTS

    task_xp = completed_tasks * 10

    study_xp = len(study_days) * 20

    total_xp = task_xp + study_xp


    # LEVEL CALCULATION

    level = total_xp // 100 + 1

    level_progress = total_xp % 100


    # ACHIEVEMENT BADGES

    badges = [

        {

            "id": "first_step",

            "name": "First Step",

            "description":
                "Complete your first task",

            "unlocked":
                completed_tasks >= 1

        },

        {

            "id": "focused_mind",

            "name": "Focused Mind",

            "description":
                "Complete your first focus session",

            "unlocked":
                total_sessions >= 1

        },

        {

            "id": "goal_getter",

            "name": "Goal Getter",

            "description":
                "Complete five tasks",

            "unlocked":
                completed_tasks >= 5

        },

        {

            "id": "explorer",

            "name": "Explorer",

            "description":
                "Complete five focus sessions",

            "unlocked":
                total_sessions >= 5

        },

        {

            "id": "growing",

            "name": "Growing Together",

            "description":
                "Study on three different days",

            "unlocked":
                len(study_days) >= 3

        },

        {

            "id": "milestone",

            "name": "Milestone Maker",

            "description":
                "Earn 100 XP",

            "unlocked":
                total_xp >= 100

        }

    ]


    return {

        "total_xp": total_xp,

        "level": level,

        "level_progress": level_progress,

        "xp_to_next_level":
            100 - level_progress,

        "completed_tasks": completed_tasks,

        "total_sessions": total_sessions,

        "study_days": len(study_days),

        "badges": badges

    }


# ==========================================
# PRIVATE STUDENT PHONE DETECTION
# ==========================================

@app.post("/monitor/detect")
async def monitor_detect(

    image: UploadFile = File(...),

    user: User = Depends(require_student)

):

    try:

        if image.content_type not in [

            "image/jpeg",

            "image/png"

        ]:

            raise HTTPException(

                status_code=415,

                detail="Unsupported image format"

            )


        image_bytes = await image.read(

            2 * 1024 * 1024 + 1

        )


        if len(image_bytes) > 2 * 1024 * 1024:

            raise HTTPException(

                status_code=413,

                detail="Image is too large"

            )


        from phone_detector import detect_phone


        result = await run_in_threadpool(

            detect_phone,

            image_bytes

        )


        return result


    except ValueError as error:

        raise HTTPException(

            status_code=400,

            detail=str(error)

        )


    except HTTPException:

        raise


    except Exception as error:

        print("DETECTION ERROR:", error)


        raise HTTPException(

            status_code=500,

            detail="Phone detection failed"

        )


    finally:

        await image.close()


# ==========================================
# GENERATE PARENT INVITATION
# ==========================================

@app.post("/student/parent-invitation")
def generate_invitation(

    db: Session = Depends(get_db),

    user: User = Depends(require_student)

):

    db.query(ParentInvitation).filter(

        ParentInvitation.student_id == user.id,

        ParentInvitation.used.is_(False)

    ).update({

        "used": True

    })


    code = secrets.token_hex(16)


    code_hash = hashlib.sha256(

        code.encode()

    ).hexdigest()


    invitation = ParentInvitation(

        student_id=user.id,

        code_hash=code_hash,

        expires_at=datetime.now(timezone.utc)
        + timedelta(minutes=15),

        used=False

    )


    db.add(invitation)

    db.commit()


    return {

        "code": code,

        "expires_in_minutes": 15

    }


# ==========================================
# CONNECT PARENT ACCOUNT
# ==========================================

@app.post("/parent/link-student")
def link_student(

    data: ParentLinkRequest,

    db: Session = Depends(get_db),

    parent: User = Depends(require_parent)

):

    code_hash = hashlib.sha256(

        data.code.strip().encode()

    ).hexdigest()


    invitation = db.query(ParentInvitation).filter(

        ParentInvitation.code_hash == code_hash,

        ParentInvitation.used.is_(False),

        ParentInvitation.expires_at >
        datetime.now(timezone.utc)

    ).with_for_update().first()


    if not invitation:

        raise HTTPException(

            status_code=400,

            detail="Invalid or expired invitation"

        )


    student = db.get(

        User,

        invitation.student_id

    )


    if not student or student.role != "student":

        raise HTTPException(

            status_code=400,

            detail="Student account unavailable"

        )


    existing = db.query(ParentStudentLink).filter(

        ParentStudentLink.parent_id == parent.id,

        ParentStudentLink.student_id == student.id

    ).with_for_update().first()


    if existing:

        existing.active = True


    else:

        link = ParentStudentLink(

            parent_id=parent.id,

            student_id=student.id,

            active=True

        )

        db.add(link)


    invitation.used = True


    try:

        db.commit()


    except IntegrityError:

        db.rollback()


        raise HTTPException(

            status_code=409,

            detail="Unable to link account. Try again."

        )


    return {

        "message": "Student linked successfully"

    }


# ==========================================
# STUDENT VIEWS LINKED PARENTS
# ==========================================

@app.get("/student/linked-parents")
def linked_parents(

    db: Session = Depends(get_db),

    student: User = Depends(require_student)

):

    records = db.query(

        ParentStudentLink,

        User

    ).join(

        User,

        User.id == ParentStudentLink.parent_id

    ).filter(

        ParentStudentLink.student_id == student.id,

        ParentStudentLink.active.is_(True)

    ).all()


    return [

        {

            "link_id": link.id,

            "name": parent.name

        }

        for link, parent in records

    ]


# ==========================================
# REVOKE PARENT PROGRESS SHARING
# ==========================================

@app.delete("/student/linked-parents/{link_id}")
def revoke_parent(

    link_id: int,

    db: Session = Depends(get_db),

    student: User = Depends(require_student)

):

    link = db.query(ParentStudentLink).filter(

        ParentStudentLink.id == link_id,

        ParentStudentLink.student_id == student.id

    ).with_for_update().first()


    if not link:

        raise HTTPException(

            status_code=404,

            detail="Connection not found"

        )


    # Disable parent access.

    link.active = False


    # ======================================
    # REVOKE REFLECTION SHARING
    # ======================================

    db.query(StudyReflection).filter(

        StudyReflection.student_id == student.id,

        StudyReflection.shared_link_id == link.id

    ).update({

        "shared_link_id": None

    })


    # ======================================
    # CLEAR LEARNING SUMMARY PERMISSIONS
    # ======================================

    db.query(SharedLearningReport).filter(

        SharedLearningReport.student_id == student.id,

        SharedLearningReport.parent_id == link.parent_id

    ).update({

        "active": False

    })


    # ======================================
    # INVALIDATE UNUSED INVITATIONS
    # ======================================

    db.query(ParentInvitation).filter(

        ParentInvitation.student_id == student.id,

        ParentInvitation.used.is_(False)

    ).update({

        "used": True

    })


    db.commit()


    return {

        "message": "Progress sharing stopped"

    }


# ==========================================
# PARENT VIEWS LINKED STUDENTS
# ==========================================

@app.get("/parent/students")
def linked_students(

    db: Session = Depends(get_db),

    parent: User = Depends(require_parent)

):

    records = db.query(

        ParentStudentLink,

        User

    ).join(

        User,

        User.id == ParentStudentLink.student_id

    ).filter(

        ParentStudentLink.parent_id == parent.id,

        ParentStudentLink.active.is_(True)

    ).all()


    return [

        {

            "id": student.id,

            "name": student.name

        }

        for link, student in records

    ]


# ==========================================
# PARENT STUDY SUMMARY
# ==========================================

@app.get("/parent/students/{student_id}/summary")
def parent_summary(

    student_id: int,

    db: Session = Depends(get_db),

    parent: User = Depends(require_parent)

):

    link = db.query(ParentStudentLink).filter(

        ParentStudentLink.parent_id == parent.id,

        ParentStudentLink.student_id == student_id,

        ParentStudentLink.active.is_(True)

    ).first()


    if not link:

        raise HTTPException(

            status_code=403,

            detail="Progress sharing is not authorized"

        )


    student = db.get(User, student_id)


    if not student or student.role != "student":

        raise HTTPException(

            status_code=404,

            detail="Student not found"

        )


    return study_statistics(

        db=db,

        user=student

    )


# ==========================================
# REGISTER READING ROOM
# ==========================================

app.include_router(

    build_library_router(require_student)

)


# ==========================================
# REGISTER RAG AI COMPANION
# ==========================================

app.include_router(

    build_rag_router(require_student)

)


# ==========================================
# REGISTER LEARNING ANALYTICS
# ==========================================

app.include_router(

    build_learning_router(require_student)

)


# ==========================================
# REGISTER PARENT STUDY REPORTS
# ==========================================

app.include_router(

    build_parent_reports_router(require_parent)

)


# ==========================================
# REGISTER PRIVATE FOCUS INSIGHTS
# ==========================================

app.include_router(

    build_focus_router(require_student)

)


# ==========================================
# REGISTER STUDY REFLECTIONS
# ==========================================

app.include_router(

    build_reflections_router(

        require_student,

        require_parent

    )

)


# ==========================================
# REGISTER EXISTING DEMO ROUTER
# ==========================================

app.include_router(

    build_demo_focus_router(require_parent)

)


# ==========================================
# REGISTER WEBSITE CLASSIFICATION
# ==========================================

app.include_router(

    build_website_router(require_student)

)


# ==========================================
# CHROME EXTENSION AUTHORIZATION
# ==========================================

app.include_router(

    build_extension_auth_router(require_student)

)


# ==========================================
# EXTENSION CLASSIFICATION API
# ==========================================

app.include_router(

    build_website_router(require_extension_student),

    prefix="/extension"

)


# ==========================================
# STUDENT WEBSITE SESSION API
# ==========================================

app.include_router(

    build_website_sessions_router(require_student)

)


# ==========================================
# EXTENSION WEBSITE SESSION API
# ==========================================

app.include_router(

    build_extension_sessions_router(

        require_extension_student

    )

)


# ==========================================
# STUDENT LEARNING SUMMARY API
# ==========================================

app.include_router(

    build_student_shared_learning_router(

        require_student

    )

)
