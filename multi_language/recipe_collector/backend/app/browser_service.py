"""Optional bounded browser fallback, isolated from the API process and its secrets."""
import logging
import os
import signal
import subprocess
import sys
import threading
from pathlib import Path

from app.http_service import MAX_BYTES, WebsiteHTTPError

logger = logging.getLogger(__name__)
_browser_slot = threading.BoundedSemaphore(1)


def browser_import_enabled():
    return os.getenv("BROWSER_IMPORT_ENABLED", "true").lower() in {"1", "true", "yes"}


def fetch_rendered_html(url):
    if not _browser_slot.acquire(blocking=False):
        raise ValueError("Another browser import is running. Please try again in a moment.")
    process = None
    try:
        # Neither the Python worker nor Chromium inherits DB/auth/Cloudinary credentials.
        allowed = {"PATH", "HOME", "USERPROFILE", "SYSTEMROOT", "WINDIR", "TEMP", "TMP", "TMPDIR", "LANG", "LC_ALL", "PLAYWRIGHT_BROWSERS_PATH"}
        environment = {key: value for key, value in os.environ.items() if key.upper() in allowed}
        process = subprocess.Popen(
            [sys.executable, "-m", "app.browser_worker", url],
            cwd=str(Path(__file__).resolve().parents[1]), env=environment,
            stdin=subprocess.DEVNULL, stdout=subprocess.PIPE, stderr=subprocess.PIPE,
            start_new_session=os.name != "nt",
        )
        try:
            content, _ = process.communicate(timeout=40)
        except subprocess.TimeoutExpired:
            if os.name == "posix":
                try:
                    os.killpg(process.pid, signal.SIGKILL)
                except ProcessLookupError:
                    pass
            else:
                process.kill()
            process.communicate()
            raise ValueError("The browser import took too long. Try pasting the recipe text instead.")
        if process.returncode == 4:
            raise WebsiteHTTPError(429)
        if process.returncode == 5:
            raise WebsiteHTTPError(401)
        if process.returncode:
            # Diagnostics may contain visited URLs; do not persist them or expose them in responses.
            reason = {2: "Playwright/Chromium is not installed", 6: "The host does not support Chromium sandboxing"}.get(process.returncode, "Page load or extraction failed")
            logger.warning("Browser import unavailable: %s (worker exit %s)", reason, process.returncode)
            message = {
                2: "Browser import is unavailable because Playwright/Chromium is missing on this server. Rebuild the backend using its Dockerfile, then try again.",
                6: "The server could not start Chromium with its sandbox. Check the backend hosting configuration; HTTP imports are still available.",
            }.get(process.returncode, "The browser could not load this recipe either. The website may require a login or block this server. Try pasting the recipe text or importing a saved HTML page.")
            raise ValueError(message)
        if not content or len(content) > MAX_BYTES:
            raise ValueError("The browser returned an empty or oversized recipe page.")
        return content.decode("utf-8")
    except OSError:
        logger.warning("The browser import worker could not be started")
        raise ValueError("The browser import is currently unavailable. Try pasting the recipe text instead.") from None
    finally:
        _browser_slot.release()
