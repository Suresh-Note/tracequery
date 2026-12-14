from time import time

from fastapi import APIRouter, Response

router = APIRouter(prefix="/api")
STARTED_AT = int(time() * 1000)


@router.get("/health")
def health_check(response: Response) -> dict[str, str]:
    response.headers["X-TraceQuery-Started"] = str(STARTED_AT)
    return {"status": "ok", "service": "TraceQuery"}
