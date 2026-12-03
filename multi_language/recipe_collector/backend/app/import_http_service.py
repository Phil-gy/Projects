"""Browser-compatible HTTP fallback, with the same public-network boundaries."""
import logging
import time
from urllib.parse import urljoin

from app.http_service import fetch_html, public_target, WebsiteHTTPError, MAX_BYTES
from app.text_service import decode_html

logger = logging.getLogger(__name__)


def fetch_import_html(url, *, deadline=None, prefer_browser=False):
    deadline = deadline if deadline is not None else time.monotonic() + 16
    if prefer_browser:
        # A 200 response can still be a login/challenge page. URL imports use
        # compatible TLS first instead of waiting for an HTTP error to select it.
        try:
            return fetch_browser_http(url, deadline=deadline)
        except ImportError:
            logger.warning("Browser-compatible HTTP transport is not installed")
        except WebsiteHTTPError as error:
            if error.status_code in {401, 429}:
                raise
            if time.monotonic() >= deadline:
                raise
        except ValueError:
            if time.monotonic() >= deadline:
                raise
        return fetch_html(url, deadline=deadline)
    try:
        return fetch_html(url, deadline=min(deadline, time.monotonic() + 6))
    except WebsiteHTTPError as error:
        if error.status_code != 403:
            raise
        original_error = error
    except ValueError as error:
        original_error = error
    try:
        return fetch_browser_http(url, deadline=deadline)
    except ImportError:
        logger.warning("Browser-compatible HTTP transport is not installed")
        raise original_error from None


def fetch_browser_http(url, *, deadline):
    from curl_cffi import CurlOpt, CurlHttpVersion
    from curl_cffi.requests import Session, RequestsError

    for _ in range(6):
        _, hostname, port, address = public_target(url)
        remaining = deadline - time.monotonic()
        if remaining <= 0:
            raise ValueError("The recipe website took too long to respond.")
        body = bytearray()
        oversized = False

        def receive(chunk):
            nonlocal oversized
            if len(body) + len(chunk) > MAX_BYTES:
                oversized = True
                return 0
            body.extend(chunk)
            return len(chunk)

        pinned = f"[{address}]" if ":" in address else address
        options = {CurlOpt.RESOLVE: [f"{hostname}:{port}:{pinned}"],
                   CurlOpt.PROXY: "", CurlOpt.NOPROXY: "*",
                   CurlOpt.HTTP_VERSION: CurlHttpVersion.V2TLS}
        try:
            # A fresh session for every redirect prevents cookie/connection reuse
            # from defeating DNS pinning or crossing the public-host boundary.
            with Session(trust_env=False, curl_options=options) as session:
                response = session.get(url, impersonate="chrome", verify=True,
                                       allow_redirects=False, timeout=min(remaining, 10),
                                       headers={"Accept-Language": "de-DE,de;q=0.9,en;q=0.8"},
                                       content_callback=receive)
                status = response.status_code
                headers = response.headers
        except RequestsError:
            if oversized:
                raise ValueError("The recipe page exceeds the 5 MB limit.") from None
            raise ValueError("The recipe website could not be loaded using either HTTP transport.") from None
        if oversized:
            raise ValueError("The recipe page exceeds the 5 MB limit.")
        if status in {301, 302, 303, 307, 308}:
            location = headers.get("Location")
            if not location:
                raise ValueError("The website returned an invalid redirect.")
            url = urljoin(url, location)
            continue
        if status >= 400:
            raise WebsiteHTTPError(status)
        content_type = headers.get("Content-Type", "").lower()
        if content_type and not any(kind in content_type for kind in ("text/html", "application/xhtml+xml")):
            raise ValueError("The URL does not point to an HTML page.")
        return decode_html(bytes(body), content_type)
    raise ValueError("The website redirected too many times.")
