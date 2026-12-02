# Railway deployment

## Shared shopping list

Deploy both frontend and backend for `/shopping-list`. No new secrets or paid services are required.
The existing startup table creation creates `shoppingitem` automatically. Use the same persistent PostgreSQL database as the recipes.
All shopping-list reads and changes require the existing admin login, so the list is not public. Both phones share the same list.
Changes save to the backend immediately; the screen refreshes every 15 seconds while visible and when you return to it. An internet connection is required to save changes; failed changes are rolled back and shown as an error.
Tapping a product moves it to “In the bag”. Undo or tapping a bought product restores it; items are not permanently deleted.
The product illustrations are unmodified Twemoji 14.0.2 SVG assets stored locally in `frontend/public/groceries`, with attribution and the CC BY 4.0 license included.

The project `.gitignore` excludes local secrets, databases, dependency directories, build output, caches, logs, backups and private keys. Environment examples, application code, tests, lockfiles and public illustration assets remain eligible for Git. Existing tracked files were checked separately; ignore rules alone do not untrack files.

Run checks before pushing, using Node 22 and a Python environment with the backend requirements installed.

```powershell
cd backend
python -m pip install -r requirements.txt
python -m unittest discover -s tests -v
cd ../frontend
npm ci
npm test
npm run typecheck
npm run build
```

## Services

The Git repository root is above `multi_language`. Set a separate Railway root directory for each service, relative to the Git repository root:

| Setting | Backend | Frontend |
| --- | --- | --- |
| Root directory | `/multi_language/recipe_collector/backend` | `/multi_language/recipe_collector/frontend` |
| Build | Install `requirements.txt` | `npm ci && npm run build` |
| Start | `uvicorn app.main:app --host 0.0.0.0 --port $PORT` | `npm run start -- --hostname 0.0.0.0 --port $PORT` |
| Runtime | Python compatible with requirements | Node 22 |

Backend Railway variables:

- `DATABASE_URL`: Railway PostgreSQL connection URL. Do not use the example SQLite database for production without a persistent volume.
- `ADMIN_PASSWORD`: unique password of at least 12 characters. Example placeholders are rejected at startup.
- `JWT_SECRET`: random secret of at least 32 characters. Changing it invalidates existing logins.
- `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET`: image storage credentials.

Frontend Railway variable:

- `NEXT_PUBLIC_API_BASE_URL`: the public HTTPS backend URL, without a trailing slash. It must be set at build time; rebuild after changing it. Never place passwords or secrets in a `NEXT_PUBLIC_` variable.

If the frontend domain changes, update the backend CORS allowlist in `app/main.py` as well. The current allowlist includes the two `rabeasrezepte.de` domains and local development.

Before a production update, back up PostgreSQL. Startup creates tables and runs the rating migration automatically.

## Review and push

From `multi_language`, stage the project specifically:

```powershell
git status --short
git diff -- recipe_collector
git add -- recipe_collector
git diff --cached --stat
git diff --cached
git commit -m "Fix recipe editing, import validation and authentication"
git push
```

Review all staged changes, including anything staged before these commands. Environment examples may be committed; actual environment files, databases, dependency directories and build output should stay untracked. Ignore rules do not remove files already tracked by Git.

`git add` only stages files. Deployment occurs after a commit is pushed to the branch connected to Railway, provided autodeploy is enabled and service settings are correct.

## Verification in this environment (2026-12-01)

- Six backend core tests passed, including validation of editable incomplete imports.
- Three frontend tests passed, including external redirect rejection.
- Backend Python files passed syntax compilation.
- Full backend tests could not run: SQLAlchemy and urllib3 are missing, and package downloads failed because DNS resolution was unavailable.
- Frontend typecheck and production build could not run: dependencies could not be downloaded. Local Node is 18.18.2; the project requires Node 22.
- Git status/diff could not be verified here: the Git invocation fails resolving the parent repository path containing spaces.

Complete the blocked checks in a working local environment before deploying. These results do not establish that production deployment succeeds.
