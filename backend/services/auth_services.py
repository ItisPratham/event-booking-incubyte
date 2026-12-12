import os
from datetime import UTC, datetime, timedelta

import jwt
from argon2 import PasswordHasher
from argon2.exceptions import VerifyMismatchError
from fastapi import HTTPException
from sqlalchemy import select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.orm import Session

from models import User

hasher = PasswordHasher()
secret = os.environ["JWT_SECRET"]
if len(secret) < 32:
    raise RuntimeError("Set JWT_SECRET to at least 32 random characters")


def register(db: Session, email: str, password: str) -> User:
    statement = (
        insert(User)
        .values(email=email.lower(), password_hash=hasher.hash(password))
        .on_conflict_do_nothing(index_elements=[User.email])
        .returning(User)
    )
    user = db.scalar(statement)
    if not user:
        raise HTTPException(409, "Email already registered")
    db.commit()
    return user


def login(db: Session, email: str, password: str):
    user = db.scalar(select(User).where(User.email == email.lower()))
    invalid = HTTPException(401, "Invalid email or password")
    if not user:
        raise invalid
    try:
        hasher.verify(user.password_hash, password)
    except VerifyMismatchError:
        raise invalid from None
    claims = {"sub": str(user.id), "exp": datetime.now(UTC) + timedelta(hours=3)}
    return {
        "access_token": jwt.encode(claims, secret, algorithm="HS256"),
        "token_type": "bearer",
        "role": user.role,
        "email": user.email,
    }
