FROM python:3.13-slim-bookworm

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PLAYWRIGHT_BROWSERS_PATH=/ms-playwright \
    BROWSER_IMPORT_ENABLED=true

WORKDIR /app
# Playwright's bundled Node needs libatomic before its --with-deps installer can run.
RUN apt-get update \
    && apt-get install -y --no-install-recommends libatomic1 \
    && rm -rf /var/lib/apt/lists/*

COPY requirements.txt ./
RUN pip install --no-cache-dir -r requirements.txt \
    && python -m playwright install --with-deps chromium \
    && useradd --create-home --uid 10001 recipeapp

COPY --chown=recipeapp:recipeapp . .
RUN chown recipeapp:recipeapp /app
USER recipeapp

# Keep Chromium's sandbox enabled. Browser startup failure never prevents API startup.
CMD ["sh", "-c", "exec uvicorn app.main:app --host 0.0.0.0 --port ${PORT:-8000}"]
