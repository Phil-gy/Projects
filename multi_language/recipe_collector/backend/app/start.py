"""Start the API without relying on shell expansion of Railway's PORT variable."""
import os

import uvicorn


def main():
    raw_port = os.environ.get("PORT", "8000").strip()
    try:
        port = int(raw_port)
    except ValueError:
        raise SystemExit("PORT must be a numeric TCP port, not a literal environment-variable expression.") from None
    if not 1 <= port <= 65535:
        raise SystemExit("PORT must be between 1 and 65535.")
    uvicorn.run("app.main:app", host="0.0.0.0", port=port)


if __name__ == "__main__":
    main()
