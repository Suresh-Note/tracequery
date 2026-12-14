from fastapi import Depends, HTTPException, Request
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer

from backend.storage import users

bearer = HTTPBearer(auto_error=False)


def current_account(request: Request, credentials: HTTPAuthorizationCredentials | None = Depends(bearer)):
    row = users.account(request.app.state.data_dir, credentials.credentials) if credentials else None
    if row is None:
        raise HTTPException(401, "Please sign in.", headers={"WWW-Authenticate": "Bearer"})
    return row


def workspace(request: Request, account=Depends(current_account)):
    folder = request.app.state.data_dir / "users" / str(account[0])
    folder.mkdir(parents=True, exist_ok=True)
    return folder
