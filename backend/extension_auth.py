
import secrets
import hashlib

from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, Depends, HTTPException
from fastapi.security import HTTPBearer
from pydantic import BaseModel, Field

from sqlalchemy import (
    Column,
    Integer,
    String,
    Boolean,
    ForeignKey,
    DateTime
)

from sqlalchemy.orm import Session
from sqlalchemy.sql import func

from database import Base, get_db
from models import User


# ==========================================
# CONFIGURATION
# ==========================================

CODE_EXPIRY_MINUTES = 5

TOKEN_EXPIRY_MINUTES = 30

extension_security = HTTPBearer(auto_error=False)


def utc_now():

    return datetime.now(timezone.utc)


def hash_secret(value):

    return hashlib.sha256(
        value.encode("utf-8")
    ).hexdigest()


# ==========================================
# EXTENSION AUTHORIZATION MODEL
# ==========================================

class ExtensionAuthorization(Base):

    __tablename__ = "extension_authorizations"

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

    code_hash = Column(
        String(64),
        unique=True,
        nullable=False,
        index=True
    )

    code_expires_at = Column(
        DateTime(timezone=True),
        nullable=False
    )

    code_used = Column(
        Boolean,
        default=False,
        nullable=False
    )

    token_hash = Column(
        String(64),
        unique=True,
        nullable=True,
        index=True
    )

    token_expires_at = Column(
        DateTime(timezone=True),
        nullable=True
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

    connected_at = Column(
        DateTime(timezone=True),
        nullable=True
    )


# ==========================================
# REQUEST SCHEMA
# ==========================================

class ExtensionConnectRequest(BaseModel):

    code: str = Field(
        min_length=32,
        max_length=128
    )


# ==========================================
# RESTRICTED EXTENSION AUTHENTICATION
# ==========================================

def require_extension_student(

    credentials=Depends(extension_security),

    db: Session = Depends(get_db)

):

    if credentials is None:

        raise HTTPException(

            status_code=401,

            detail="Extension authorization required"

        )

    token = credentials.credentials

    token_hash = hash_secret(token)

    authorization = db.query(
        ExtensionAuthorization
    ).filter(

        ExtensionAuthorization.token_hash == token_hash,

        ExtensionAuthorization.active == True,

        ExtensionAuthorization.code_used == True,

        ExtensionAuthorization.token_expires_at > utc_now()

    ).first()

    if authorization is None:

        raise HTTPException(

            status_code=401,

            detail="Extension authorization expired or revoked"

        )

    student = db.get(
        User,
        authorization.student_id
    )

    if not student or student.role != "student":

        raise HTTPException(

            status_code=403,

            detail="Student access required"

        )

    return student


# ==========================================
# BUILD EXTENSION AUTHORIZATION ROUTER
# ==========================================

def build_extension_auth_router(require_student):

    router = APIRouter(

        prefix="/website/extension",

        tags=["Chrome Extension Authorization"]

    )


    # ======================================
    # GENERATE ONE-TIME AUTHORIZATION CODE
    # ======================================

    @router.post("/authorize")
    def authorize_extension(

        db: Session = Depends(get_db),

        student: User = Depends(require_student)

    ):

        # Serialize authorization changes for
        # this student.

        db.query(User).filter(

            User.id == student.id

        ).with_for_update().one()

        # Invalidate previous unused codes.

        db.query(ExtensionAuthorization).filter(

            ExtensionAuthorization.student_id == student.id,

            ExtensionAuthorization.code_used == False

        ).update({

            "code_used": True

        }, synchronize_session=False)

        code = secrets.token_urlsafe(32)

        authorization = ExtensionAuthorization(

            student_id=student.id,

            code_hash=hash_secret(code),

            code_expires_at=utc_now() + timedelta(
                minutes=CODE_EXPIRY_MINUTES
            ),

            code_used=False,

            active=False

        )

        db.add(authorization)

        db.commit()

        return {

            "authorization_code": code,

            "expires_in_seconds":
                CODE_EXPIRY_MINUTES * 60,

            "message":
                "Use this code to connect your extension"

        }


    # ======================================
    # EXCHANGE CODE FOR EXTENSION TOKEN
    # ======================================

    @router.post("/connect")
    def connect_extension(

        payload: ExtensionConnectRequest,

        db: Session = Depends(get_db)

    ):

        code_hash = hash_secret(
            payload.code.strip()
        )

        candidate = db.query(
            ExtensionAuthorization
        ).filter(

            ExtensionAuthorization.code_hash == code_hash

        ).first()

        if candidate is None:

            raise HTTPException(

                status_code=400,

                detail="Invalid or expired authorization code"

            )

        # Lock the student before modifying
        # authorization records.

        student = db.query(User).filter(

            User.id == candidate.student_id

        ).with_for_update().first()

        if not student or student.role != "student":

            raise HTTPException(

                status_code=403,

                detail="Student account unavailable"

            )

        authorization = db.query(
            ExtensionAuthorization
        ).filter(

            ExtensionAuthorization.code_hash == code_hash,

            ExtensionAuthorization.code_used == False,

            ExtensionAuthorization.code_expires_at > utc_now()

        ).populate_existing().with_for_update().first()

        if authorization is None:

            raise HTTPException(

                status_code=400,

                detail="Invalid, expired or already used code"

            )

        # Revoke previous connected extensions.

        db.query(ExtensionAuthorization).filter(

            ExtensionAuthorization.student_id == student.id,

            ExtensionAuthorization.active == True

        ).update({

            "active": False

        }, synchronize_session=False)

        # Generate a restricted opaque token.
        # Store only its hash in PostgreSQL.

        extension_token = secrets.token_urlsafe(48)

        expiry = utc_now() + timedelta(
            minutes=TOKEN_EXPIRY_MINUTES
        )

        authorization.code_used = True

        authorization.token_hash = hash_secret(
            extension_token
        )

        authorization.token_expires_at = expiry

        authorization.connected_at = utc_now()

        authorization.active = True

        student_name = student.name

        db.commit()

        return {

            "extension_token": extension_token,

            "token_type": "bearer",

            "expires_at": expiry.isoformat(),

            "expires_in_seconds":
                TOKEN_EXPIRY_MINUTES * 60,

            "student_name": student_name,

            "scope": "website:classify",

            "message": "Extension connected successfully"

        }


    # ======================================
    # CHECK CONNECTION FROM STUDENT DASHBOARD
    # ======================================

    @router.get("/status")
    def extension_status(

        db: Session = Depends(get_db),

        student: User = Depends(require_student)

    ):

        authorization = db.query(
            ExtensionAuthorization
        ).filter(

            ExtensionAuthorization.student_id == student.id,

            ExtensionAuthorization.active == True,

            ExtensionAuthorization.token_expires_at > utc_now()

        ).order_by(

            ExtensionAuthorization.connected_at.desc()

        ).first()

        if authorization is None:

            return {

                "connected": False,

                "connected_at": None,

                "expires_at": None

            }

        return {

            "connected": True,

            "connected_at":
                authorization.connected_at.isoformat(),

            "expires_at":
                authorization.token_expires_at.isoformat(),

            "scope": "website:classify"

        }


    # ======================================
    # DISCONNECT FROM STUDENT DASHBOARD
    # ======================================

    @router.post("/disconnect")
    def disconnect_extension(

        db: Session = Depends(get_db),

        student: User = Depends(require_student)

    ):

        db.query(User).filter(

            User.id == student.id

        ).with_for_update().one()

        db.query(ExtensionAuthorization).filter(

            ExtensionAuthorization.student_id == student.id

        ).update({

            "active": False,

            "code_used": True

        }, synchronize_session=False)

        db.commit()

        return {

            "connected": False,

            "message": "Extension disconnected successfully"

        }

    return router
