#!/usr/bin/env bash
# ==============================================================================
# setup.sh — Cài đặt & kiểm tra môi trường cho dự án Game 2D CFG -> CNF & CYK
# Hỗ trợ: Linux & macOS (an toàn với đường dẫn có dấu cách như "THLT PROJECT")
# ==============================================================================
set -u

cd "$(dirname "$0")" || {
    echo "✗ Lỗi: Không thể chuyển vào thư mục chứa dự án." >&2
    exit 1
}
PROJECT_DIR="$(pwd)"

for arg in "$@"; do
    case "$arg" in
        -h|--help)
            echo "Cách dùng: ./setup.sh [--no-pause]"
            echo "  Kiểm tra Python / Node.js, tạo .venv (tùy chọn) và kiểm tra cú pháp JS."
            exit 0
            ;;
    esac
done

echo "============================================================"
echo "  Thiết lập môi trường — Game 2D CFG -> CNF & CYK (Đề tài 8)"
echo "  Thư mục: $PROJECT_DIR"
echo "============================================================"

# Đảm bảo quyền thực thi cho các script trên Linux/macOS
chmod +x "setup.sh" "run.sh" 2>/dev/null || true

# 1. Kiểm tra tệp cốt lõi của trò chơi
if [ ! -f "index.html" ]; then
    echo "✗ Lỗi: Không tìm thấy tệp index.html trong '$PROJECT_DIR'." >&2
    exit 1
fi
echo "• Đã xác nhận tệp giao diện chính (index.html)."

# 2. Kiểm tra Python 3 (tùy chọn cho HTTP server & pytest)
PY_CMD=""
if command -v python3 >/dev/null 2>&1 && python3 -c "import sys; sys.exit(0 if sys.version_info[0] >= 3 else 1)" >/dev/null 2>&1; then
    PY_CMD="python3"
elif command -v python >/dev/null 2>&1 && python -c "import sys; sys.exit(0 if sys.version_info[0] >= 3 else 1)" >/dev/null 2>&1; then
    PY_CMD="python"
fi

if [ -n "$PY_CMD" ]; then
    PY_VER="$("$PY_CMD" --version 2>&1)"
    echo "• Phát hiện Python: $PY_VER ($PY_CMD)"

    # Thiết lập .venv nếu chưa có
    VENV_READY=0
    if [ -x ".venv/bin/python" ]; then
        VENV_READY=1
        echo "• Môi trường ảo .venv đã sẵn sàng."
    else
        echo "• Đang khởi tạo môi trường ảo .venv (tùy chọn cho pytest)..."
        if "$PY_CMD" -m venv ".venv" >/dev/null 2>&1 && [ -x ".venv/bin/python" ]; then
            VENV_READY=1
            echo "• Đã tạo thành công môi trường ảo .venv."
        else
            rm -rf ".venv" 2>/dev/null || true
            echo "! Lưu ý: Hệ thống thiếu gói python3-venv nên bỏ qua tạo .venv (game vẫn chạy bình thường)."
        fi
    fi

    # Cài đặt requirements.txt (pytest) nhẹ nhàng, không báo lỗi nếu offline
    if [ -f "requirements.txt" ]; then
        if [ "$VENV_READY" -eq 1 ]; then
            if ".venv/bin/python" -c "import pytest" >/dev/null 2>&1; then
                echo "• Thư viện kiểm thử pytest đã có sẵn trong .venv."
            elif ".venv/bin/python" -m pip install --quiet --disable-pip-version-check --retries 1 --timeout 8 -r "requirements.txt" >/dev/null 2>&1; then
                echo "• Đã cài đặt thành công pytest vào .venv từ requirements.txt."
            else
                echo "! Lưu ý: Không thể tải pytest (có thể đang offline) — Game 2D không cần thư viện ngoài và vẫn chạy 100%."
            fi
        else
            if "$PY_CMD" -c "import pytest" >/dev/null 2>&1 || command -v pytest >/dev/null 2>&1; then
                echo "• Đã có sẵn pytest trên hệ thống."
            elif "$PY_CMD" -m pip install --user --quiet --disable-pip-version-check --retries 1 --timeout 8 -r "requirements.txt" >/dev/null 2>&1; then
                echo "• Đã cài đặt pytest (--user) từ requirements.txt."
            else
                echo "! Lưu ý: Bỏ qua cài đặt pytest (offline hoặc môi trường quản lý bởi hệ điều hành) — Game vẫn chạy bình thường."
            fi
        fi
    fi
else
    echo "! Không tìm thấy Python 3 — ./run.sh sẽ tự động dùng Node.js hoặc mở trực tiếp trình duyệt."
fi

# 3. Kiểm tra Node.js và cú pháp các tệp JavaScript
if command -v node >/dev/null 2>&1; then
    NODE_VER="$(node --version 2>&1)"
    echo "• Phát hiện Node.js: $NODE_VER — Đang kiểm tra cú pháp js/*.js..."
    JS_COUNT=0
    JS_FAIL=0
    for js_file in "js/"*.js; do
        [ -e "$js_file" ] || continue
        JS_COUNT=$((JS_COUNT + 1))
        if ! node --check "$js_file"; then
            echo "✗ Lỗi cú pháp JavaScript tại: $js_file" >&2
            JS_FAIL=1
        fi
    done
    if [ "$JS_FAIL" -ne 0 ]; then
        exit 1
    fi
    echo "• Kiểm tra cú pháp thành công ($JS_COUNT tệp JavaScript hợp lệ)."
else
    echo "! Không tìm thấy Node.js — bỏ qua bước kiểm tra cú pháp JS (không ảnh hưởng khi chơi game)."
fi

echo "------------------------------------------------------------"
echo "✓ Cài đặt hoàn tất! Chạy ./run.sh để mở game."
echo "============================================================"
exit 0
