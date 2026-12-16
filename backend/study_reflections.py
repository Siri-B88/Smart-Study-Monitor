
from datetime import datetime

from fastapi import (
    APIRouter,
    Depends,
    HTTPException
)

from pydantic import BaseModel, Field

from sqlalchemy import (
    Column,
    Integer,
    Text,
    DateTime,
    ForeignKey,
    func
)

from sqlalchemy.orm import Session

from database import Base, get_db

from models import ParentStudentLink


# ==========================================
# DATABASE MODEL
# ==========================================

class StudyReflection(Base):

    __tablename__ = "study_reflections"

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

    shared_link_id = Column(
        Integer,
        ForeignKey(
            "parent_student_links.id",
            ondelete="SET NULL"
        ),
        nullable=True
    )

    reflection = Column(
        Text,
        nullable=False
    )

    created_at = Column(
        DateTime(timezone=True),
        server_default=func.now(),
        nullable=False
    )


# ==========================================
# REQUEST SCHEMAS
# ==========================================

class ReflectionCreate(BaseModel):

    reflection: str = Field(
        min_length=1,
        max_length=1000
    )


class ReflectionShare(BaseModel):

    link_id: int | None = None


# ==========================================
# RESPONSE FORMAT
# ==========================================

def serialize_reflection(record):

    return {

        "id": record.id,

        "reflection": record.reflection,

        "shared_link_id": record.shared_link_id,

        "created_at":
            record.created_at.isoformat()

    }


# ==========================================
# ROUTER
# ==========================================

def build_reflections_router(
    require_student,
    require_parent
):

    router = APIRouter(
        tags=["Study Reflections"]
    )


    # ======================================
    # CREATE PRIVATE REFLECTION
    # ======================================

    @router.post(
        "/student/reflections",
        status_code=201
    )
    def create_reflection(

        data: ReflectionCreate,

        db: Session = Depends(get_db),

        student=Depends(require_student)

    ):

        content = data.reflection.strip()

        if not content:

            raise HTTPException(
                status_code=422,
                detail="Reflection cannot be empty."
            )

        record = StudyReflection(

            student_id=student.id,

            reflection=content,

            shared_link_id=None

        )

        db.add(record)
        db.commit()
        db.refresh(record)

        return serialize_reflection(record)


    # ======================================
    # GET PERSONAL REFLECTIONS
    # ======================================

    @router.get("/student/reflections")
    def get_reflections(

        db: Session = Depends(get_db),

        student=Depends(require_student)

    ):

        records = db.query(
            StudyReflection
        ).filter(

            StudyReflection.student_id ==
            student.id

        ).order_by(

            StudyReflection.created_at.desc()

        ).all()

        return [

            serialize_reflection(record)

            for record in records

        ]


    # ======================================
    # SHARE OR UNSHARE A REFLECTION
    # ======================================

    @router.patch(
        "/student/reflections/{reflection_id}/share"
    )
    def update_sharing(

        reflection_id: int,

        data: ReflectionShare,

        db: Session = Depends(get_db),

        student=Depends(require_student)

    ):

        record = db.query(
            StudyReflection
        ).filter(

            StudyReflection.id ==
            reflection_id,

            StudyReflection.student_id ==
            student.id

        ).first()

        if not record:

            raise HTTPException(
                status_code=404,
                detail="Reflection not found."
            )


        # Null removes sharing permission.

        if data.link_id is None:

            record.shared_link_id = None

        else:

            link = db.query(
                ParentStudentLink
            ).filter(

                ParentStudentLink.id ==
                data.link_id,

                ParentStudentLink.student_id ==
                student.id,

                ParentStudentLink.active == True

            ).with_for_update().first()

            if not link:

                raise HTTPException(
                    status_code=403,
                    detail="Parent connection unavailable."
                )

            record.shared_link_id = link.id

        db.commit()
        db.refresh(record)

        return serialize_reflection(record)


    # ======================================
    # DELETE PERSONAL REFLECTION
    # ======================================

    @router.delete(
        "/student/reflections/{reflection_id}"
    )
    def delete_reflection(

        reflection_id: int,

        db: Session = Depends(get_db),

        student=Depends(require_student)

    ):

        record = db.query(
            StudyReflection
        ).filter(

            StudyReflection.id ==
            reflection_id,

            StudyReflection.student_id ==
            student.id

        ).first()

        if not record:

            raise HTTPException(
                status_code=404,
                detail="Reflection not found."
            )

        db.delete(record)
        db.commit()

        return {
            "message":
                "Reflection deleted successfully."
        }


    # ======================================
    # PARENT VIEWS SHARED REFLECTIONS
    # ======================================

    @router.get(
        "/parent/students/{student_id}/reflections"
    )
    def parent_reflections(

        student_id: int,

        db: Session = Depends(get_db),

        parent=Depends(require_parent)

    ):

        link = db.query(
            ParentStudentLink
        ).filter(

            ParentStudentLink.parent_id ==
            parent.id,

            ParentStudentLink.student_id ==
            student_id,

            ParentStudentLink.active == True

        ).first()

        if not link:

            raise HTTPException(
                status_code=403,
                detail="Sharing is not authorized."
            )


        records = db.query(
            StudyReflection
        ).filter(

            StudyReflection.student_id ==
            student_id,

            StudyReflection.shared_link_id ==
            link.id

        ).order_by(

            StudyReflection.created_at.desc()

        ).limit(50).all()

        return [

            {
                "id": record.id,

                "reflection": record.reflection,

                "created_at":
                    record.created_at.isoformat()
            }

            for record in records

        ]


    return router
