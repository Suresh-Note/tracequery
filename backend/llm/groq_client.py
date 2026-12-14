import json
import os

import requests
from dotenv import dotenv_values
from fastapi import HTTPException
from backend import observability
from backend.config import PROJECT_ROOT
from backend.llm.prompts import PLANNER

MODEL = "openai/gpt-oss-120b"


def model_options(settings=None):
    if settings is None:
        settings = dotenv_values(PROJECT_ROOT / ".env")
    def setting(name, fallback):
        return os.getenv(name) or settings.get(name) or fallback

    gpt = setting("GROQ_GPT_MODEL", MODEL)
    qwen = setting("GROQ_QWEN_MODEL", "qwen/qwen3.8-27b")
    default = setting("GROQ_MODEL", gpt)
    return {"default": default, "models": list(dict.fromkeys([gpt, qwen, default]))}


def plan(context, *, model=None):
    settings = dotenv_values(PROJECT_ROOT / ".env")
    model = model or model_options(settings)["default"]
    key = os.getenv("GROQ_API_KEY") or settings.get("GROQ_API_KEY")
    if not key:
        raise HTTPException(503, "Set GROQ_API_KEY in the project .env to use the analyst.")
    observability.provider_started(model)
    try:
        response = requests.post(
            "https://api.groq.com/openai/v1/chat/completions",
            headers={"Authorization": f"Bearer {key}"},
            json={"model": model, "temperature": 0, "max_completion_tokens": 3000,
                  "response_format": {"type": "json_object"},
                  "messages": [{"role": "system", "content": PLANNER},
                               {"role": "user", "content": json.dumps(context, ensure_ascii=False)}]},
            timeout=(5, 35), allow_redirects=False,
        )
    except requests.exceptions.ProxyError as exc:
        raise HTTPException(503, "The backend could not reach its configured proxy. Check the proxy settings in the terminal running TraceQuery and restart the backend.") from exc
    except requests.exceptions.SSLError as exc:
        raise HTTPException(503, "The backend could not verify Groq's HTTPS connection. Check the certificate configuration.") from exc
    except requests.Timeout as exc:
        raise HTTPException(504, "Groq timed out while planning the query. Please retry.") from exc
    except requests.RequestException as exc:
        raise HTTPException(503, "The backend could not connect to api.groq.com. Check its network connection and retry.") from exc
    if response.status_code == 429:
        raise HTTPException(429, "Groq rate limit reached. Please retry shortly.")
    if response.status_code != 200:
        raise HTTPException(502, f"Groq could not plan this query (HTTP {response.status_code}).")
    try:
        payload = response.json()
        if not isinstance(payload, dict):
            raise ValueError("Invalid response")
        observability.provider_finished(payload)
        choice = payload["choices"][0]
        if choice.get("finish_reason") != "stop":
            raise ValueError("Incomplete response")
        return json.loads(choice["message"]["content"])
    except (ValueError, KeyError, IndexError, TypeError) as exc:
        raise HTTPException(502, "Groq returned an incomplete query plan.") from exc
