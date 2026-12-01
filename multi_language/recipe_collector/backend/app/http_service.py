"""Bounded HTTP fetches pinned to a validated public IP, including redirects."""
import ipaddress
import socket
from urllib.parse import urljoin, urlsplit

import certifi
import urllib3

MAX_BYTES = 5 * 1024 * 1024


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
    return parsed.scheme, hostname, port, addresses[0]


def fetch_html(url: str) -> str:
    for _ in range(6):
        scheme, hostname, port, address = public_target(url)
        parsed = urlsplit(url)
        path = (parsed.path or "/") + ("?" + parsed.query if parsed.query else "")
        host_header = f"[{hostname}]" if ":" in hostname else hostname
        if port != (443 if scheme == "https" else 80):
            host_header += f":{port}"
        options = dict(host=address, port=port, timeout=urllib3.Timeout(connect=5, read=15))
        if scheme == "https":
            pool = urllib3.HTTPSConnectionPool(**options, server_hostname=hostname, assert_hostname=hostname,
                                             cert_reqs="CERT_REQUIRED", ca_certs=certifi.where())
        else:
            pool = urllib3.HTTPConnectionPool(**options)
        response = None
        try:
            response = pool.urlopen("GET", path, headers={"Host": host_header, "User-Agent": "RecipeCollector/1.0",
                                    "Accept": "text/html,application/xhtml+xml", "Accept-Encoding": "identity"},
                                    redirect=False, retries=False, preload_content=False)
            if response.status in {301, 302, 303, 307, 308}:
                location = response.headers.get("Location")
                if not location:
                    raise ValueError("The website returned an invalid redirect.")
                url = urljoin(url, location)
                continue
            if response.status >= 400:
                raise ValueError(f"The website returned HTTP {response.status}. Please add the recipe manually if it blocks imports.")
            content_type = response.headers.get("Content-Type", "").lower()
            if content_type and not any(kind in content_type for kind in ("text/html", "application/xhtml+xml")):
                raise ValueError("The URL does not point to an HTML page.")
            content = response.read(MAX_BYTES + 1, decode_content=True)
            if len(content) > MAX_BYTES:
                raise ValueError("The recipe page exceeds the 5 MB limit.")
            import re
            charset = re.search(r"charset=[\"']?([\w-]+)", content_type)
            encoding = charset.group(1) if charset else "utf-8"
            try:
                return content.decode(encoding, errors="replace")
            except LookupError:
                return content.decode("utf-8", errors="replace")
        except urllib3.exceptions.HTTPError as error:
            raise ValueError("The recipe website could not be loaded.") from error
        finally:
            if response is not None:
                response.close()
            pool.close()
    raise ValueError("The website redirected too many times.")
