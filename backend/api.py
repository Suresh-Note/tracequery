from contextlib import asynccontextmanager

from fastapi import FastAPI

from backend.routes.auth import router as auth_router
from backend.routes.questions import router as query_router
from backend.storage.users import initialize
from backend.config import get_data_dir
from backend.routes.datasets import router as datasets_router
from backend.routes.reports import router as reports_router
from backend.routes.quality import router as quality_router
from backend.routes.health import router as health_router


@asynccontextmanager
async def lifespan(app: FastAPI):
    data_dir = get_data_dir()
    data_dir.mkdir(parents=True, exist_ok=True)
    initialize(data_dir)
    app.state.data_dir = data_dir
    yield


app = FastAPI(title="TraceQuery API", version="0.1.0", lifespan=lifespan)
app.include_router(health_router)
app.include_router(auth_router)
app.include_router(datasets_router)
app.include_router(query_router)
app.include_router(reports_router)
app.include_router(quality_router)
