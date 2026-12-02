"""Per-import loopback proxy: Chromium keeps its own TLS, destinations stay public and pinned."""
import select
import socket
import threading
import time
from contextlib import contextmanager
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import urlsplit

from app.http_service import public_target


class PublicProxy(ThreadingHTTPServer):
    daemon_threads = True
    block_on_close = False

    def __init__(self):
        super().__init__(("127.0.0.1", 0), ProxyHandler)
        self.deadline = time.monotonic() + 35
        self.remaining = 64 * 1024 * 1024
        self.connections = 0
        self.lock = threading.Lock()
        self.active = set()

    def charge(self, amount):
        with self.lock:
            self.remaining -= amount
            if self.remaining < 0 or time.monotonic() >= self.deadline:
                raise OSError("Browser import network budget exceeded")

    def connect_public(self, url):
        _, _, port, address = public_target(url)
        with self.lock:
            self.connections += 1
            if self.connections > 150 or len(self.active) >= 24:
                raise OSError("Too many browser connections")
        self.charge(0)
        # Connect to the validated numeric IP, never resolve the hostname a second time.
        remote = socket.socket(socket.AF_INET6 if ":" in address else socket.AF_INET, socket.SOCK_STREAM)
        try:
            remote.settimeout(4)
            remote.connect((address, port))
        except Exception:
            remote.close()
            raise
        with self.lock:
            self.active.add(remote)
        return remote

    def release(self, remote):
        with self.lock:
            self.active.discard(remote)
        remote.close()


class ProxyHandler(BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"

    def setup(self):
        super().setup()
        self.connection.settimeout(5)

    def log_message(self, *_):
        # Do not log recipe URLs, cookies, headers or query parameters.
        pass

    def relay(self, remote):
        while time.monotonic() < self.server.deadline:
            readable, _, _ = select.select([self.connection, remote], [], [], 0.5)
            for source in readable:
                data = source.recv(65536)
                if not data:
                    return
                self.server.charge(len(data))
                (remote if source is self.connection else self.connection).sendall(data)

    def do_CONNECT(self):
        remote = None
        connected = False
        self.close_connection = True
        try:
            target = urlsplit("https://" + self.path)
            if target.path or target.query or target.fragment or target.port != 443:
                raise ValueError("Invalid tunnel target")
            remote = self.server.connect_public("https://" + self.path)
            self.send_response(200, "Connection established")
            self.end_headers()
            self.wfile.flush()
            connected = True
            self.relay(remote)
        except (ValueError, OSError):
            if not connected:
                self.send_error(403, "Destination unavailable")
        finally:
            if remote is not None:
                self.server.release(remote)

    def do_GET(self):
        remote = None
        self.close_connection = True
        try:
            target = urlsplit(self.path)
            if target.scheme != "http":
                raise ValueError("HTTP proxy requires an absolute HTTP URL")
            if self.headers.get("Transfer-Encoding") or int(self.headers.get("Content-Length", "0")) != 0:
                raise ValueError("Request bodies are not allowed")
            remote = self.server.connect_public(self.path)
            host = target.hostname.encode("idna").decode("ascii")
            if ":" in host:
                host = "[" + host + "]"
            path = (target.path or "/") + ("?" + target.query if target.query else "")
            headers = [f"{self.command} {path} HTTP/1.1", f"Host: {host}", "Connection: close"]
            excluded = {"host", "connection", "proxy-connection", "proxy-authorization", "transfer-encoding", "content-length", "upgrade"}
            for key, value in self.headers.items():
                if key.lower() not in excluded:
                    headers.append(f"{key}: {value}")
            request = ("\r\n".join(headers) + "\r\n\r\n").encode("iso-8859-1")
            self.server.charge(len(request))
            remote.sendall(request)
            while time.monotonic() < self.server.deadline:
                data = remote.recv(65536)
                if not data:
                    return
                self.server.charge(len(data))
                self.connection.sendall(data)
        except (ValueError, OSError):
            if remote is None:
                self.send_error(403, "Destination unavailable")
        finally:
            if remote is not None:
                self.server.release(remote)

    do_HEAD = do_GET


@contextmanager
def public_browser_proxy():
    server = PublicProxy()
    thread = threading.Thread(target=server.serve_forever, kwargs={"poll_interval": 0.1}, daemon=True)
    thread.start()
    try:
        yield f"http://127.0.0.1:{server.server_port}"
    finally:
        server.shutdown()
        with server.lock:
            connections = list(server.active)
        for connection in connections:
            try:
                connection.shutdown(socket.SHUT_RDWR)
            except OSError:
                pass
            connection.close()
        server.server_close()
        thread.join(timeout=1)
