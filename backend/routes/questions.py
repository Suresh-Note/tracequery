from typing import Literal

from backend.services.analytics_agent import ask
from backend.llm.groq_client import model_options
from backend.storage import definitions, reports
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, ConfigDict, Field

from backend.security.auth import workspace
from backend.storage.query_executor import execute

router = APIRouter(prefix="/api/datasets", tags=["SQL"])


class Query(BaseModel):
    sql: str = Field(min_length=1, max_length=16000)


@router.post("/{name}/query")
def query(name: str, body: Query, folder=Depends(workspace)):
    return execute(folder, name, body.sql)

class Ask(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True, extra="forbid")
    question: str = Field(min_length=1, max_length=2000)
    allow_hosted: bool = False
    model: str | None = Field(default=None, min_length=1, max_length=128)


@router.get("/analyst/models", dependencies=[Depends(workspace)])
def available_models():
    return model_options()


class Documentation(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True, extra="forbid")
    kind: Literal["metric", "join"]
    term: str = Field(min_length=1, max_length=100)
    description: str = Field(min_length=1, max_length=500)


@router.post("/{name}/ask")
def ask_question(name: str, body: Ask, folder=Depends(workspace)):
    if body.model is not None and body.model not in model_options()["models"]:
        raise HTTPException(422, "This model is unavailable. Refresh and select another model.")
    answer = ask(folder, name, body.question, body.allow_hosted, model=body.model)
    if answer["action"] == "answer":
        answer["report_id"] = reports.save(folder, name, body.question, answer)
    return answer


@router.get("/{name}/documentation")
def documentation(name: str, folder=Depends(workspace)):
    _, notes = definitions.context(folder, name)
    return {"notes": notes}


@router.put("/{name}/documentation")
def approve_documentation(name: str, body: Documentation, folder=Depends(workspace)):
    definitions.save(folder, name, body.kind, body.term, body.description)
    return {"status": "saved"}
