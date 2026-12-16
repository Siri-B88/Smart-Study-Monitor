from datetime import datetime
from typing import Literal
from pydantic import BaseModel, EmailStr, Field


class UserRegister(BaseModel):
    name: str = Field(min_length=2, max_length=100)
    email: EmailStr
    password: str = Field(min_length=8, max_length=128)
    role: Literal["student", "parent"]


class UserLogin(BaseModel):
    email: EmailStr
    password: str = Field(max_length=128)
    role: Literal["student", "parent"]


class UserResponse(BaseModel):
    id: int
    name: str
    email: EmailStr
    role: str

    model_config = {"from_attributes": True}
class TaskCreate(BaseModel):
    title: str = Field(
        min_length=1,
        max_length=200
    )


class TaskUpdate(BaseModel):
    completed: bool


class TaskResponse(BaseModel):
    id: int
    title: str
    completed: bool
    created_at: datetime
    completed_at: datetime | None = None

    model_config = {"from_attributes": True}
from uuid import UUID


class StudySessionCreate(BaseModel):
    session_key: UUID

    duration_seconds: int = Field(
        ge=60,
        le=2700
    )


class StudySessionResponse(BaseModel):
    id: int
    duration_seconds: int
    completed_at: datetime

    model_config = {"from_attributes": True}
class ParentLinkRequest(BaseModel):
    code: str = Field(
        min_length=32,
        max_length=64
    )