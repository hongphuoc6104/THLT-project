@echo off
setlocal EnableExtensions
chcp 65001 >nul 2>&1

REM Chuyển an toàn vào thư mục chứa script (hỗ trợ đường dẫn có dấu cách như "THLT PROJECT")
cd /d "%~dp0" || (
    echo [✗] Lỗi: Không thể chuyển vào thư mục dự án.
    exit /b 1
)

REM Phát hiện trường hợp người dùng nháy đúp chuột trực tiếp từ Windows Explorer
set "IS_DOUBLE_CLICK=0"
echo(%CMDCMDLINE%| find /i "%~nx0" >nul 2>&1
if not errorlevel 1 set "IS_DOUBLE_CLICK=1"

set "NO_PAUSE=0"
if defined CI set "NO_PAUSE=1"

:parse_args
if "%~1"=="" goto :args_done
if /i "%~1"=="--no-pause" (
    set "NO_PAUSE=1"
    shift
    goto :parse_args
)
if /i "%~1"=="-h" goto :show_help
if /i "%~1"=="--help" goto :show_help
shift
goto :parse_args

:show_help
echo Cách dùng: setup.bat [--no-pause]
echo   Kiểm tra Python / Node.js, thiết lập .venv ^(tùy chọn^) và kiểm tra cú pháp JS.
exit /b 0

:args_done
echo ============================================================
echo   Thiết lập môi trường — Game 2D CFG -^> CNF ^& CYK ^(Đề tài 8^)
echo   Thư mục: "%CD%"
echo ============================================================

if not exist "index.html" (
    echo [✗] Lỗi: Không tìm thấy tệp index.html trong thư mục dự án!
    set "EXIT_CODE=1"
    goto :finish
)
echo • Đã xác nhận tệp giao diện chính: index.html

REM 1. Phát hiện Python 3 (ưu tiên py -3, sau đó python; tránh Windows Store stub)
set "PY_EXE="
set "PY_ARGS="

py -3 -c "import sys; sys.exit(0 if sys.version_info[0]>=3 else 1)" >nul 2>&1
if not errorlevel 1 (
    set "PY_EXE=py"
    set "PY_ARGS=-3"
    goto :python_found
)

python -c "import sys; sys.exit(0 if sys.version_info[0]>=3 else 1)" >nul 2>&1
if not errorlevel 1 (
    set "PY_EXE=python"
    set "PY_ARGS="
    goto :python_found
)

echo ! Không tìm thấy Python 3 trên máy.
echo   Không sao cả! Game 2D viết bằng HTML5/JS thuần nên run.bat vẫn khởi chạy mượt mà
echo   qua Node.js hoặc mở trực tiếp trên trình duyệt mặc định!
goto :check_node

:python_found
for /f "delims=" %%V in ('%PY_EXE% %PY_ARGS% --version 2^>^&1') do set "PY_VER=%%V"
echo • Phát hiện Python: %PY_VER%

if exist ".venv\Scripts\python.exe" (
    echo • Môi trường ảo .venv đã sẵn sàng.
    goto :install_deps
)

echo • Đang khởi tạo môi trường ảo .venv ^(tùy chọn cho pytest^)...
%PY_EXE% %PY_ARGS% -m venv ".venv" >nul 2>&1
if exist ".venv\Scripts\python.exe" (
    echo • Đã tạo thành công môi trường ảo .venv.
    goto :install_deps
)

if exist ".venv" rmdir /s /q ".venv" >nul 2>&1
echo ! Lưu ý: Không tạo được .venv — sử dụng trực tiếp Python hệ thống.
goto :install_deps_sys

:install_deps
if not exist "requirements.txt" goto :check_node
".venv\Scripts\python.exe" -c "import pytest" >nul 2>&1
if not errorlevel 1 (
    echo • Thư viện kiểm thử pytest đã có sẵn trong .venv.
    goto :check_node
)
".venv\Scripts\python.exe" -m pip install --quiet --disable-pip-version-check --retries 1 --timeout 8 -r "requirements.txt" >nul 2>&1
if not errorlevel 1 (
    echo • Đã cài đặt thành công pytest vào .venv từ requirements.txt.
) else (
    echo ! Lưu ý: Không thể tải pytest ^(có thể đang offline^) — Game vẫn chạy bình thường 100%%!
)
goto :check_node

:install_deps_sys
if not exist "requirements.txt" goto :check_node
%PY_EXE% %PY_ARGS% -c "import pytest" >nul 2>&1
if not errorlevel 1 (
    echo • Đã có sẵn pytest trên hệ thống.
    goto :check_node
)
%PY_EXE% %PY_ARGS% -m pip install --user --quiet --disable-pip-version-check --retries 1 --timeout 8 -r "requirements.txt" >nul 2>&1
if not errorlevel 1 (
    echo • Đã cài đặt pytest ^(--user^) từ requirements.txt.
) else (
    echo ! Lưu ý: Bỏ qua cài đặt pytest ^(có thể đang offline^) — Game vẫn chạy bình thường 100%%!
)

:check_node
where node >nul 2>&1
if errorlevel 1 (
    echo ! Không tìm thấy Node.js trong PATH — bỏ qua kiểm tra cú pháp JS.
    goto :all_ok
)

for /f "delims=" %%N in ('node --version 2^>^&1') do set "NODE_VER=%%N"
echo • Phát hiện Node.js: %NODE_VER% — Đang kiểm tra cú pháp js\*.js...

set "JS_FAIL=0"
set "JS_COUNT=0"
for %%F in ("js\*.js") do (
    set /a JS_COUNT+=1
    node --check "%%~fF"
    if errorlevel 1 (
        echo [✗] Lỗi cú pháp JavaScript tại: "%%~nxF"
        set "JS_FAIL=1"
    )
)
if "%JS_FAIL%"=="1" (
    set "EXIT_CODE=1"
    goto :finish
)
echo • Kiểm tra cú pháp thành công ^(%JS_COUNT% tệp JavaScript hợp lệ^).

:all_ok
echo ------------------------------------------------------------
echo ✓ Cài đặt hoàn tất! Chạy run.bat để mở game.
echo ============================================================
set "EXIT_CODE=0"

:finish
if "%NO_PAUSE%"=="0" if "%IS_DOUBLE_CLICK%"=="1" pause
exit /b %EXIT_CODE%
