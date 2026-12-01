import os
from pathlib import Path

from dotenv import load_dotenv

load_dotenv(Path(__file__).resolve().parents[1] / ".env")


def validate_auth_config():
    password = os.getenv("ADMIN_PASSWORD", "")
    secret = os.getenv("JWT_SECRET", "")
    if len(password) < 12 or password == "admin" or password.startswith("replace-with-"):
        raise RuntimeError("ADMIN_PASSWORD must contain at least 12 characters.")
    if len(secret) < 32 or secret == "local-development-secret" or secret.startswith("replace-with-"):
        raise RuntimeError("JWT_SECRET must contain at least 32 random characters.")
