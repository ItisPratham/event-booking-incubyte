from fastapi import APIRouter
from pydantic import BaseModel, EmailStr, Field

from database import Database
from services import auth_services

router = APIRouter(prefix="/api/auth", tags=["Authentication"])


class Credentials(BaseModel, extra="forbid"):
    email: EmailStr
    password: str = Field(min_length=8, max_length=128)


@router.post("/register", status_code=201)
def register(data: Credentials, db: Database):
    user = auth_services.register(db, data.email, data.password)
    return {"id": user.id, "email": user.email, "role": user.role}


@router.post("/login")
def login(data: Credentials, db: Database):
    return auth_services.login(db, data.email, data.password)
