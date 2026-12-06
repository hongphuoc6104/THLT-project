import argparse
import http.server
import json
from pathlib import Path
import signal
import socket
import threading
import webbrowser

from presenter.step_recorder import build_trace

WEB_DIR = Path(__file__).resolve().parent / "web"


def find_free_port(start_port: int, limit: int = 16) -> int:
    for port in range(start_port, min(start_port + limit, 65536)):
        with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
            if s.connect_ex(("127.0.0.1", port)) == 0:
                continue
        with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s2:
            s2.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
            try:
                s2.bind(("127.0.0.1", port))
                return port
            except OSError:
                continue
    raise RuntimeError(f"No free port in {start_port}..{start_port + limit - 1}")


class AppHandler(http.server.SimpleHTTPRequestHandler):
    extensions_map = {
        **http.server.SimpleHTTPRequestHandler.extensions_map,
        ".html": "text/html; charset=utf-8",
        ".css": "text/css; charset=utf-8",
        ".js": "application/javascript; charset=utf-8",
        ".json": "application/json; charset=utf-8",
        ".svg": "image/svg+xml",
    }

    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(WEB_DIR), **kwargs)

    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        super().end_headers()

    def log_message(self, fmt, *args):
        return

    def do_GET(self):
        path = self.path.split("?", 1)[0]
        if path in ("/", "/present.html"):
            self.path = "/index.html"
        super().do_GET()

    def do_POST(self):
        if self.path.split("?", 1)[0] != "/api/build":
            self.send_error(404, "Not Found")
            return
        length = int(self.headers.get("Content-Length", "0"))
        body = self.rfile.read(length).decode("utf-8") if length > 0 else "{}"
        payload = json.loads(body or "{}")
        result = build_trace(payload.get("text", ""))
        raw = json.dumps(result, ensure_ascii=False).encode("utf-8")
        self.send_response(200)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(raw)))
        self.end_headers()
        self.wfile.write(raw)


class Server(http.server.ThreadingHTTPServer):
    allow_reuse_address = True
    daemon_threads = True


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--port", "-p", type=int, default=8765)
    parser.add_argument("--no-open", action="store_true")
    args = parser.parse_args()

    signal.signal(signal.SIGINT, lambda *_: exit(0))
    if hasattr(signal, "SIGTERM"):
        signal.signal(signal.SIGTERM, lambda *_: exit(0))

    port = find_free_port(args.port)
    url = f"http://localhost:{port}"
    with Server(("127.0.0.1", port), AppHandler) as httpd:
        print(url, flush=True)
        if not args.no_open:
            threading.Timer(0.1, webbrowser.open, args=[url]).start()
        httpd.serve_forever()


if __name__ == "__main__":
    main()
