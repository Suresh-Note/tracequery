import os
from pathlib import Path

from dotenv import dotenv_values


PROJECT_ROOT = Path(__file__).resolve().parent.parent


def get_data_dir() -> Path:
    value = os.environ.get("DATA_DIR")
    if value is None:
        value = dotenv_values(PROJECT_ROOT / ".env").get("DATA_DIR")
    return (PROJECT_ROOT / (value or "data")).resolve()
