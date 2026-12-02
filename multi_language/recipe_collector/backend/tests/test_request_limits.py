import unittest
from fastapi import FastAPI, Request
from fastapi.testclient import TestClient
from app.request_limits import RequestSizeLimit


class RequestLimitTests(unittest.TestCase):
    def test_declared_and_chunked_bodies_are_limited_before_parsing(self):
        app = FastAPI()
        app.add_middleware(RequestSizeLimit, maximum=16)

        @app.post("/echo")
        async def echo(request: Request):
            return {"length": len(await request.body())}

        with TestClient(app) as client:
            self.assertEqual(client.post("/echo", content=b"small").json(), {"length": 5})
            self.assertEqual(client.post("/echo", content=b"x" * 17).status_code, 413)
            self.assertEqual(client.post("/echo", content=iter([b"x" * 8, b"y" * 12])).status_code, 413)
