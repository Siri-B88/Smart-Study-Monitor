from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy import Column, Integer, String, Boolean, ForeignKey, UniqueConstraint, CheckConstraint
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.orm import Session
from database import Base, get_db

class ReadingProgress(Base):
    __tablename__ = 'reading_progress'
    id = Column(Integer, primary_key=True)
    student_id = Column(Integer, ForeignKey('users.id', ondelete='CASCADE'), nullable=False)
    book_id = Column(String(40), nullable=False)
    chapter = Column(Integer, nullable=False, default=0)
    favorite = Column(Boolean, nullable=False, default=False)
    __table_args__ = (UniqueConstraint('student_id', 'book_id'), CheckConstraint('chapter BETWEEN 0 AND 2'))

BOOK_IDS = {'small-steps', 'curious-code', 'quiet-garden', 'little-lantern'}

class ReadingUpdate(BaseModel):
    chapter: int | None = Field(default=None, ge=0, le=2)
    favorite: bool | None = None

def build_library_router(require_student):
    router = APIRouter(prefix='/library', tags=['Reading Room'])

    @router.get('/progress')
    def get_progress(db: Session = Depends(get_db), user=Depends(require_student)):
        rows = db.query(ReadingProgress).filter_by(student_id=user.id).all()
        return {r.book_id: {'chapter': r.chapter, 'favorite': r.favorite} for r in rows}

    @router.put('/progress/{book_id}')
    def save_progress(book_id: str, data: ReadingUpdate, db: Session = Depends(get_db), user=Depends(require_student)):
        if book_id not in BOOK_IDS:
            raise HTTPException(404, 'Book not found')
        changes = data.model_dump(exclude_none=True)
        if not changes:
            raise HTTPException(422, 'No changes supplied')
        stmt = insert(ReadingProgress).values(student_id=user.id, book_id=book_id, chapter=changes.get('chapter', 0), favorite=changes.get('favorite', False))
        stmt = stmt.on_conflict_do_update(index_elements=['student_id', 'book_id'], set_=changes).returning(ReadingProgress.chapter, ReadingProgress.favorite)
        row = db.execute(stmt).one()
        result = {'chapter': row.chapter, 'favorite': row.favorite}
        db.commit()
        return result

    return router
