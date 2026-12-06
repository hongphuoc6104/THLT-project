#!/usr/bin/env bash
# ==============================================================================
# run.sh — Khởi chạy Game 2D CFG -> CNF & CYK (hoặc chạy bộ kiểm thử tự động)
# Hỗ trợ: Linux & macOS (an toàn với đường dẫn có dấu cách như "THLT PROJECT")
# Cờ hỗ trợ:
#   --port <PORT>   Cổng HTTP ưu tiên (mặc định: 8765, tự tìm cổng trống 8765..8780)
#   --no-open       Không tự mở trình duyệt (dùng cho kiểm thử tự động / headless)
#   --test          Chạy bộ kiểm thử pytest rồi thoát
# ==============================================================================
set -u

cd "$(dirname "$0")" || {
    echo "✗ Lỗi: Không thể chuyển vào thư mục chứa dự án." >&2
    exit 1
}
PROJECT_DIR="$(pwd)"

PORT=8765
PORT_EXPLICIT=0
NO_OPEN=0
RUN_TEST=0
TEST_ARGS=()

while [ $# -gt 0 ]; do
    case "$1" in
        --port|-p)
            if [ $# -lt 2 ] || [ -z "${2:-}" ]; then
                echo "✗ Lỗi: Cờ --port cần một số cổng hợp lệ (ví dụ: --port 8765)." >&2
                exit 1
            fi
            PORT="$2"
            PORT_EXPLICIT=1
            shift 2
            ;;
        --port=*)
            PORT="${1#*=}"
            PORT_EXPLICIT=1
            shift
            ;;
        --no-open)
            NO_OPEN=1
            shift
            ;;
        --test)
            RUN_TEST=1
            shift
            while [ $# -gt 0 ]; do
                TEST_ARGS+=("$1")
                shift
            done
            ;;
        -h|--help)
            echo "Cách dùng: ./run.sh [--port <PORT>] [--no-open] [--test]"
            echo "  --port <PORT>   Chọn cổng HTTP (mặc định 8765, tự dò cổng trống 8765..8780)"
            echo "  --no-open       Chỉ chạy máy chủ HTTP, không tự động mở trình duyệt"
            echo "  --test          Chạy bộ kiểm thử tự động pytest và thoát"
            exit 0
            ;;
        *)
            echo "✗ Lỗi: Tham số không hợp lệ: $1 (dùng --help để xem hướng dẫn)." >&2
            exit 1
            ;;
    esac
done

# Phát hiện Python 3
PY_CMD=""
if command -v python3 >/dev/null 2>&1 && python3 -c "import sys; sys.exit(0 if sys.version_info[0] >= 3 else 1)" >/dev/null 2>&1; then
    PY_CMD="python3"
elif command -v python >/dev/null 2>&1 && python -c "import sys; sys.exit(0 if sys.version_info[0] >= 3 else 1)" >/dev/null 2>&1; then
    PY_CMD="python"
fi

# Chế độ chạy kiểm thử (--test)
if [ "$RUN_TEST" -eq 1 ]; then
    if [ -x ".venv/bin/pytest" ]; then
        exec ".venv/bin/pytest" "${TEST_ARGS[@]}"
    elif command -v pytest >/dev/null 2>&1; then
        exec pytest "${TEST_ARGS[@]}"
    elif [ -n "$PY_CMD" ]; then
        exec "$PY_CMD" -m pytest "${TEST_ARGS[@]}"
    else
        echo "✗ Lỗi: Không tìm thấy pytest. Hãy chạy ./setup.sh trước." >&2
        exit 1
    fi
fi

# Kiểm tra tính hợp lệ của số cổng
case "$PORT" in
    ''|*[!0-9]*)
        echo "✗ Lỗi: Số cổng '$PORT' không hợp lệ (phải là số nguyên từ 1 đến 65535)." >&2
        exit 1
        ;;
esac
if [ "$PORT" -lt 1 ] || [ "$PORT" -gt 65535 ]; then
    echo "✗ Lỗi: Số cổng '$PORT' nằm ngoài phạm vi 1..65535." >&2
    exit 1
fi

if [ "$PORT_EXPLICIT" -eq 1 ]; then
    MAX_PORT=$((PORT + 15))
    [ "$MAX_PORT" -gt 65535 ] && MAX_PORT=65535
else
    MAX_PORT=8780
fi

HAS_NODE=0
if command -v node >/dev/null 2>&1; then
    HAS_NODE=1
fi

open_browser_url() {
    local url="$1"
    if command -v xdg-open >/dev/null 2>&1; then
        xdg-open "$url" >/dev/null 2>&1 &
    elif command -v open >/dev/null 2>&1; then
        open "$url" >/dev/null 2>&1 &
    elif command -v sensible-browser >/dev/null 2>&1; then
        sensible-browser "$url" >/dev/null 2>&1 &
    else
        echo "! Không tìm thấy xdg-open/open. Hãy mở thủ công trên trình duyệt: $url"
    fi
}

# Trường hợp không có cả Python lẫn Node.js: mở trực tiếp tệp index.html
if [ -z "$PY_CMD" ] && [ "$HAS_NODE" -eq 0 ]; then
    echo "! Không tìm thấy Python 3 hoặc Node.js — Đang mở trực tiếp tệp index.html..."
    if [ "$NO_OPEN" -eq 0 ]; then
        open_browser_url "$PROJECT_DIR/present.html"
    else
        echo "Đường dẫn tệp: $PROJECT_DIR/present.html (bản đầy đủ: index.html)"
    fi
    exit 0
fi

# Tìm cổng trống bắt đầu từ $PORT (mặc định 8765..8780)
find_free_port() {
    local start_p="$1"
    local end_p="$2"
    if [ -n "$PY_CMD" ]; then
        "$PY_CMD" - "$start_p" "$end_p" <<'PYEOF'
import socket, sys
start_p, end_p = int(sys.argv[1]), int(sys.argv[2])
for p in range(start_p, end_p + 1):
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
        s.settimeout(0.15)
        if s.connect_ex(("127.0.0.1", p)) == 0:
            continue
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s2:
        s2.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
        try:
            s2.bind(("127.0.0.1", p))
            print(p)
            sys.exit(0)
        except OSError:
            continue
sys.exit(1)
PYEOF
    else
        node -e '
const net = require("net");
const start = Number(process.argv[1]);
const end = Number(process.argv[2]);
(function check(p) {
  if (p > end) process.exit(1);
  const c = net.connect({ host: "127.0.0.1", port: p }, () => {
    c.destroy();
    check(p + 1);
  });
  c.on("error", () => {
    const s = net.createServer();
    s.once("error", () => check(p + 1));
    s.listen(p, "127.0.0.1", () => {
      s.close(() => { console.log(p); process.exit(0); });
    });
  });
})(start);
' "$start_p" "$end_p"
    fi
}

CHOSEN_PORT="$(find_free_port "$PORT" "$MAX_PORT")" || {
    echo "✗ Lỗi: Không tìm thấy cổng trống trong khoảng ${PORT}..${MAX_PORT}." >&2
    exit 1
}
if [ "$CHOSEN_PORT" != "$PORT" ]; then
    echo "! Cổng $PORT đang bận — tự động chuyển sang cổng trống $CHOSEN_PORT."
fi
PORT="$CHOSEN_PORT"
URL="http://localhost:${PORT}/present.html"

PY_SERVER_CODE='
import http.server
import os
import signal
import sys

signal.signal(signal.SIGINT, lambda *_: os._exit(0))
signal.signal(signal.SIGTERM, lambda *_: os._exit(0))

port = int(sys.argv[1])

class NoCacheHandler(http.server.SimpleHTTPRequestHandler):
    extensions_map = {
        **http.server.SimpleHTTPRequestHandler.extensions_map,
        ".html": "text/html; charset=utf-8",
        ".css": "text/css; charset=utf-8",
        ".js": "application/javascript; charset=utf-8",
        ".json": "application/json; charset=utf-8",
        ".svg": "image/svg+xml",
    }

    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        super().end_headers()

    def log_message(self, fmt, *args):
        pass

class ReusableThreadingServer(http.server.ThreadingHTTPServer):
    allow_reuse_address = True
    daemon_threads = True

with ReusableThreadingServer(("127.0.0.1", port), NoCacheHandler) as httpd:
    httpd.serve_forever()
'

NODE_SERVER_CODE='
const http = require("http");
const fs = require("fs");
const path = require("path");

const port = Number(process.argv[1]);
const root = process.cwd();
const mime = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".ico": "image/x-icon"
};

process.on("SIGINT", () => process.exit(0));
process.on("SIGTERM", () => process.exit(0));

const server = http.createServer((req, res) => {
  let reqPath = "/";
  try {
    reqPath = decodeURIComponent((req.url || "/").split("?")[0]);
  } catch (_) {
    res.writeHead(400, { "Cache-Control": "no-store" });
    res.end("Bad Request");
    return;
  }
  if (reqPath === "/") reqPath = "/index.html";
  const fullPath = path.resolve(root, "." + reqPath);
  if (fullPath !== root && !fullPath.startsWith(root + path.sep)) {
    res.writeHead(403, { "Cache-Control": "no-store" });
    res.end("Forbidden");
    return;
  }
  fs.stat(fullPath, (statErr, st) => {
    const target = (!statErr && st.isDirectory()) ? path.join(fullPath, "index.html") : fullPath;
    fs.readFile(target, (err, data) => {
      if (err) {
        res.writeHead(404, { "Cache-Control": "no-store", "Content-Type": "text/plain; charset=utf-8" });
        res.end("404 Not Found");
        return;
      }
      const ext = path.extname(target).toLowerCase();
      res.writeHead(200, {
        "Cache-Control": "no-store",
        "Content-Type": mime[ext] || "application/octet-stream"
      });
      res.end(req.method === "HEAD" ? undefined : data);
    });
  });
});

server.listen(port, "127.0.0.1");
'

echo "============================================================"
echo "  Đang chạy Game 2D CFG -> CNF & CYK tại: $URL"
echo "  Nhấn Ctrl+C để dừng máy chủ."
echo "============================================================"

# Chế độ --no-open: dùng exec trực tiếp để tiến trình server dùng đúng PID của run.sh (0 tiến trình con dư thừa)
if [ "$NO_OPEN" -eq 1 ]; then
    if [ -n "$PY_CMD" ]; then
        exec "$PY_CMD" -c "$PY_SERVER_CODE" "$PORT"
    else
        exec node -e "$NODE_SERVER_CODE" "$PORT"
    fi
fi

# Chế độ tương tác: chạy server nền, đợi cổng sẵn sàng, mở trình duyệt và bẫy INT/TERM để dọn sạch tiến trình
SERVER_PID=""
cleanup() {
    trap - INT TERM EXIT
    if [ -n "$SERVER_PID" ] && kill -0 "$SERVER_PID" 2>/dev/null; then
        kill "$SERVER_PID" 2>/dev/null || true
        wait "$SERVER_PID" 2>/dev/null || true
    fi
    echo ""
    echo "• Đã dừng máy chủ HTTP an toàn."
    exit 0
}
trap cleanup INT TERM EXIT

if [ -n "$PY_CMD" ]; then
    "$PY_CMD" -c "$PY_SERVER_CODE" "$PORT" &
    SERVER_PID=$!
else
    node -e "$NODE_SERVER_CODE" "$PORT" &
    SERVER_PID=$!
fi

# Chờ cho tới khi cổng thực sự lắng nghe trước khi gọi xdg-open / open
check_listening() {
    if [ -n "$PY_CMD" ]; then
        "$PY_CMD" -c "import socket,sys; s=socket.socket(); s.settimeout(0.2); rc=s.connect_ex(('127.0.0.1', int(sys.argv[1]))); s.close(); sys.exit(0 if rc==0 else 1)" "$PORT" >/dev/null 2>&1
    else
        node -e "const n=require('net'),s=n.connect({host:'127.0.0.1',port:Number(process.argv[1])},()=>{s.destroy();process.exit(0)});s.on('error',()=>process.exit(1));" "$PORT" >/dev/null 2>&1
    fi
}

ATTEMPTS=0
while [ "$ATTEMPTS" -lt 30 ]; do
    if ! kill -0 "$SERVER_PID" 2>/dev/null; then
        echo "✗ Lỗi: Máy chủ HTTP dừng đột ngột khi khởi động." >&2
        exit 1
    fi
    if check_listening; then
        break
    fi
    sleep 0.1
    ATTEMPTS=$((ATTEMPTS + 1))
done

open_browser_url "$URL"
wait "$SERVER_PID"
