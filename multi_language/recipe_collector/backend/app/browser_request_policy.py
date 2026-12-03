"""Public browser navigation with narrowly scoped first-party data requests."""
from urllib.parse import urlsplit

MAX_POST_BYTES = 64 * 1024


def browser_request_allowed(request, source_url, count):
    target, source = urlsplit(request.url), urlsplit(source_url)
    if (count > 180 or target.scheme not in {"http", "https"}
            or not target.hostname or target.username or target.password
            or request.resource_type in {"image", "media", "font"}):
        return False
    if request.method in {"GET", "HEAD"}:
        return True
    # Modern public pages use POST for GraphQL reads and cookie choices.
    # Only small HTTPS XHR/fetch requests to the original origin are allowed.
    try:
        same_origin = (source.scheme == target.scheme == "https"
                       and source.hostname == target.hostname
                       and (source.port or 443) == (target.port or 443) == 443)
    except ValueError:
        return False
    if request.method != "POST" or not same_origin or request.resource_type not in {"xhr", "fetch"}:
        return False
    content_type = request.headers.get("content-type", "").split(";", 1)[0].strip().lower()
    if content_type not in {"application/json", "application/x-www-form-urlencoded"}:
        return False
    return len(request.post_data_buffer or b"") <= MAX_POST_BYTES
