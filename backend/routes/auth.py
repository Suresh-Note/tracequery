import re
import sqlite3

import bcrypt
from fastapi import APIRouter, Depends, HTTPException, Request
from pydantic import BaseModel, Field, SecretStr

from backend.security.auth import bearer, current_account
from backend.storage import users

router = APIRouter(prefix="/api/auth", tags=["Accounts"])
DUMMY_HASH = bcrypt.hashpw(b"placeholder", bcrypt.gensalt())


class Credentials(BaseModel):
    email: str = Field(min_length=3, max_length=254)
    password: SecretStr


def fields(body):
    email = body.email.strip().casefold()
    password = body.password.get_secret_value().encode()
    if not re.fullmatch(r"[^@\s]+@[^@\s]+\.[^@\s]+", email) or not 8 <= len(password) <= 72:
        raise HTTPException(422, "Enter a valid email and a password of 8 to 72 UTF-8 bytes.")
    return email, password


@router.post("/register", status_code=201)
def register(body: Credentials, request: Request):
    email, password = fields(body)
    try:
        token = users.register(request.app.state.data_dir, email, bcrypt.hashpw(password, bcrypt.gensalt()))
    except sqlite3.IntegrityError as exc:
        raise HTTPException(409, "Account already registered.") from exc
    return {"token": token, "email": email}


@router.post("/login")
def login(body: Credentials, request: Request):
    email, password = fields(body)
    folder = request.app.state.data_dir
    row = users.credentials(folder, email)
    valid = bcrypt.checkpw(password, row[1] if row else DUMMY_HASH)
    if not valid or not row:
        if row is None and not users.has_accounts(folder):
            raise HTTPException(401, "This workspace has no accounts yet. Select Create an account to get started.")
        raise HTTPException(401, "Invalid email or password.")
    return {"token": users.login(folder, row[0]), "email": email}


@router.get("/me")
def me(account=Depends(current_account)):
    return {"email": account[1]}


@router.post("/logout")
def logout(request: Request, credentials=Depends(bearer), account=Depends(current_account)):
    users.revoke(request.app.state.data_dir, credentials.credentials)
    return {"status": "signed out"}
