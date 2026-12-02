from starlette.exceptions import HTTPException
from starlette.responses import JSONResponse


class RequestSizeLimit:
    """Bound bodies before JSON/multipart parsing, including chunked uploads."""
    def __init__(self, app, maximum=12 * 1024 * 1024):
        self.app, self.maximum = app, maximum

    async def __call__(self, scope, receive, send):
        if scope["type"] != "http" or scope["method"] not in ("POST", "PUT", "PATCH", "DELETE"):
            return await self.app(scope, receive, send)
        headers = dict(scope.get("headers", []))
        length = headers.get(b"content-length")
        if length:
            try:
                declared = int(length)
                if declared < 0: raise ValueError()
            except ValueError:
                return await JSONResponse({"detail": "Invalid Content-Length"}, status_code=400)(scope, receive, send)
            if declared > self.maximum:
                return await JSONResponse({"detail": "Request body too large"}, status_code=413)(scope, receive, send)
        consumed = 0

        async def limited_receive():
            nonlocal consumed
            message = await receive()
            if message["type"] == "http.request":
                consumed += len(message.get("body", b""))
                if consumed > self.maximum:
                    raise HTTPException(413, "Request body too large")
            return message

        await self.app(scope, limited_receive, send)
