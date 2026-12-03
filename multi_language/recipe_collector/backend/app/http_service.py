"""Bounded HTTP fetches pinned to a validated public IP, including redirects."""
import ipaddress
import json
import socket
import time
from urllib.parse import urljoin, urlsplit

import certifi
import urllib3
from app.text_service import decode_html

MAX_BYTES = 5 * 1024 * 1024


class WebsiteHTTPError(ValueError):
    def __init__(self, status_code: int):
        self.status_code = status_code
        if status_code in {401, 403}:
            message = "This website blocks automatic imports. Open it in your browser and import a saved HTML page below."
        elif status_code == 429:
            message = "This website is rate-limiting imports. Please wait before trying again, or import a saved HTML page."
        else:
            message = f"The website returned HTTP {status_code}. Try importing a saved HTML page instead."
        super().__init__(message)


def public_target(url: str) -> tuple[str, str, int, str]:
    parsed = urlsplit(url)
    if parsed.scheme not in {"http", "https"} or not parsed.hostname or parsed.username or parsed.password:
        raise ValueError("Please use a public HTTP or HTTPS URL without credentials.")
    port = parsed.port or (443 if parsed.scheme == "https" else 80)
    if port not in {80, 443}:
        raise ValueError("Only standard web ports are allowed.")
    hostname = parsed.hostname.encode("idna").decode("ascii")
    try:
        addresses = list(dict.fromkeys(item[4][0] for item in socket.getaddrinfo(hostname, port, type=socket.SOCK_STREAM)))
    except socket.gaierror as error:
        raise ValueError("The recipe website could not be resolved.") from error
    if not addresses or any(not ipaddress.ip_address(address).is_global for address in addresses):
        raise ValueError("Local and private network addresses are not allowed.")
    # Validate ALL addresses first, then prefer IPv4 on hosts without IPv6 egress.
    address = next((address for address in addresses if ipaddress.ip_address(address).version == 4), addresses[0])
    return parsed.scheme, hostname, port, address


def _fetch_text(url: str, *, deadline: float | None = None, content_types=("text/html", "application/xhtml+xml"), accept="text/html,application/xhtml+xml", max_bytes=MAX_BYTES) -> str:
    deadline = deadline if deadline is not None else time.monotonic() + 20
    for _ in range(6):
        scheme, hostname, port, address = public_target(url)
        remaining = deadline - time.monotonic()
        if remaining <= 0:
            raise ValueError("The recipe website took too long to respond.")
        parsed = urlsplit(url)
        path = (parsed.path or "/") + ("?" + parsed.query if parsed.query else "")
        host_header = f"[{hostname}]" if ":" in hostname else hostname
        if port != (443 if scheme == "https" else 80):
            host_header += f":{port}"
        options = dict(host=address, port=port, timeout=urllib3.Timeout(connect=min(5, remaining), read=min(15, remaining)))
        if scheme == "https":
            pool = urllib3.HTTPSConnectionPool(**options, server_hostname=hostname, assert_hostname=hostname,
                                             cert_reqs="CERT_REQUIRED", ca_certs=certifi.where())
        else:
            pool = urllib3.HTTPConnectionPool(**options)
        response = None
        try:
            response = pool.urlopen("GET", path, headers={"Host": host_header,
                                    "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
                                    "Accept": accept, "Accept-Language": "de-DE,de;q=0.9,en;q=0.8", "Accept-Encoding": "identity"},
                                    redirect=False, retries=False, preload_content=False)
            if response.status in {301, 302, 303, 307, 308}:
                location = response.headers.get("Location")
                if not location:
                    raise ValueError("The website returned an invalid redirect.")
                url = urljoin(url, location)
                continue
            if response.status >= 400:
                raise WebsiteHTTPError(response.status)
            content_type = response.headers.get("Content-Type", "").lower()
            if content_type and not any(kind in content_type for kind in content_types):
                raise ValueError("The URL returned an unsupported content type.")
            content = response.read(max_bytes + 1, decode_content=True)
            if len(content) > max_bytes:
                raise ValueError("The response exceeds the download size limit.")
            return decode_html(content, content_type)
        except urllib3.exceptions.HTTPError as error:
            raise ValueError("The recipe website could not be loaded.") from error
        finally:
            if response is not None:
                response.close()
            pool.close()
    raise ValueError("The website redirected too many times.")



def fetch_html(url: str, *, deadline: float | None = None) -> str:
    return _fetch_text(url, deadline=deadline)


def fetch_json(url: str, *, deadline: float | None = None):
    """Small public JSON responses; same pinned DNS, TLS and redirect validation."""
    content = _fetch_text(url, deadline=deadline, content_types=("application/json", "text/javascript"), accept="application/json", max_bytes=256 * 1024)
    try:
        return json.loads(content)
    except (ValueError, RecursionError):
        raise ValueError("The public API did not return valid JSON.") from None
