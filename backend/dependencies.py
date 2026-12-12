from typing import Annotated

import jwt
from fastapi import Depends, HTTPException
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer

from database import Database
from models import User
from services.auth_services import secret


def current_user(
    db: Database, token: Annotated[HTTPAuthorizationCredentials, Depends(HTTPBearer())]
):
    try:
        claims = jwt.decode(
            token.credentials, secret, algorithms=["HS256"], options={"require": ["exp", "sub"]}
        )
        user = db.get(User, int(claims["sub"]))
    except (jwt.InvalidTokenError, ValueError):
        user = None
    if not user:
        raise HTTPException(401, "Please sign in again")
    return user


CurrentUser = Annotated[User, Depends(current_user)]


def admin_only(user: CurrentUser):
    if user.role != "admin":
        raise HTTPException(403, "Admin access required")
    return user


Admin = Annotated[User, Depends(admin_only)]
