@echo off
setlocal EnableExtensions
chcp 65001 >nul 2>&1

REM Chuyển an toàn vào thư mục chứa script (hỗ trợ đường dẫn có dấu cách như "THLT PROJECT")
cd /d "%~dp0" || (
    echo [✗] Lỗi: Không thể chuyển vào thư mục dự án.
    exit /b 1
)

set "PORT=8765"
set "PORT_EXPLICIT=0"
set "NO_OPEN=0"
set "RUN_TEST=0"

:parse_args
if "%~1"=="" goto :args_done
if /i "%~1"=="--port" (
    if "%~2"=="" (
        echo [✗] Lỗi: Cờ --port cần kèm theo số cổng ^(ví dụ: run.bat --port 8765^).
        exit /b 1
    )
    set "PORT=%~2"
    set "PORT_EXPLICIT=1"
    shift
    shift
    goto :parse_args
)
if /i "%~1"=="-p" (
    if "%~2"=="" (
        echo [✗] Lỗi: Cờ -p cần kèm theo số cổng.
        exit /b 1
    )
    set "PORT=%~2"
    set "PORT_EXPLICIT=1"
    shift
    shift
    goto :parse_args
)
set "CUR_ARG=%~1"
if /i "%CUR_ARG:~0,7%"=="--port=" (
    set "PORT=%CUR_ARG:~7%"
    set "PORT_EXPLICIT=1"
    shift
    goto :parse_args
)
if /i "%~1"=="--no-open" (
    set "NO_OPEN=1"
    shift
    goto :parse_args
)
if /i "%~1"=="--test" (
    set "RUN_TEST=1"
    shift
    goto :args_done
)
if /i "%~1"=="-h" goto :show_help
if /i "%~1"=="--help" goto :show_help
echo [✗] Tham số không hợp lệ: %~1 ^(dùng --help để xem hướng dẫn^).
exit /b 1

:show_help
echo Cách dùng: run.bat [--port ^<PORT^>] [--no-open] [--test]
echo   --port ^<PORT^>   Chọn cổng HTTP ^(mặc định 8765, tự động dò cổng trống 8765..8780^)
echo   --no-open       Chỉ chạy máy chủ HTTP, không tự mở trình duyệt
echo   --test          Chạy bộ kiểm thử tự động pytest và thoát
exit /b 0

:args_done
REM Phát hiện Python 3 (ưu tiên py -3, sau đó python; tránh Windows Store stub)
set "PY_EXE="
set "PY_ARGS="

py -3 -c "import sys; sys.exit(0 if sys.version_info[0]>=3 else 1)" >nul 2>&1
if not errorlevel 1 (
    set "PY_EXE=py"
    set "PY_ARGS=-3"
    goto :after_py_check
)

python -c "import sys; sys.exit(0 if sys.version_info[0]>=3 else 1)" >nul 2>&1
if not errorlevel 1 (
    set "PY_EXE=python"
    set "PY_ARGS="
)

:after_py_check
if "%RUN_TEST%"=="1" goto :run_tests

set /a PORT_NUM=%PORT% 2>nul
if "%PORT_NUM%"=="" (
    echo [✗] Lỗi: Số cổng "%PORT%" không hợp lệ.
    exit /b 1
)
if %PORT_NUM% LSS 1 (
    echo [✗] Lỗi: Số cổng phải từ 1 đến 65535.
    exit /b 1
)
if %PORT_NUM% GTR 65535 (
    echo [✗] Lỗi: Số cổng phải từ 1 đến 65535.
    exit /b 1
)
set "PORT=%PORT_NUM%"

if "%PORT_EXPLICIT%"=="1" (
    set /a MAX_PORT=%PORT%+15
) else (
    set "MAX_PORT=8780"
)
if %MAX_PORT% GTR 65535 set "MAX_PORT=65535"

REM Ưu tiên 1: Chạy HTTP server bằng Python 3 (ThreadingHTTPServer + Cache-Control: no-store)
if defined PY_EXE goto :serve_python

REM Ưu tiên 2: Dự phòng bằng Node.js HTTP static server (zero-dependency)
where node >nul 2>&1
if not errorlevel 1 goto :serve_node

REM Ưu tiên 3: Không có cả Python lẫn Node.js -> Mở trực tiếp index.html trên trình duyệt!
echo ============================================================
echo   ! Không tìm thấy Python 3 hoặc Node.js trên máy.
echo   • Đang mở trực tiếp tệp giao diện index.html trên trình duyệt!
echo ============================================================
if "%NO_OPEN%"=="0" (
    start "" "%~dp0present.html"
)
exit /b 0

:serve_python
set "CHOSEN_PORT="
for /f %%P in ('%PY_EXE% %PY_ARGS% -c "exec('import socket,sys\nh,a,b=sys.argv[1],int(sys.argv[2]),int(sys.argv[3])\nfor p in range(a,b+1):\n s=socket.socket();s.settimeout(0.15);busy=(s.connect_ex((h,p))==0);s.close()\n if busy:continue\n s2=socket.socket();s2.setsockopt(socket.SOL_SOCKET,socket.SO_REUSEADDR,1)\n try:s2.bind((h,p));s2.close();print(p);break\n except OSError:s2.close()')" 127.0.0.1 %PORT% %MAX_PORT%') do set "CHOSEN_PORT=%%P"

if not defined CHOSEN_PORT (
    echo [✗] Lỗi: Không tìm thấy cổng trống trong khoảng %PORT%..%MAX_PORT%.
    exit /b 1
)
if not "%CHOSEN_PORT%"=="%PORT%" (
    echo ! Cổng %PORT% đang bận — tự động chuyển sang cổng trống %CHOSEN_PORT%.
)
set "PORT=%CHOSEN_PORT%"

echo ============================================================
echo   Đang chạy Game 2D CFG -^> CNF ^& CYK tại:
echo     http://localhost:%PORT%/present.html   (ban day du: /index.html)
echo   Nhấn Ctrl+C để dừng máy chủ.
echo ============================================================

if "%NO_OPEN%"=="0" (
    start "" "http://localhost:%PORT%/present.html"
)

%PY_EXE% %PY_ARGS% -c "import os,signal,sys,http.server as h; signal.signal(signal.SIGINT,lambda *_:os._exit(0)); hasattr(signal,'SIGTERM') and signal.signal(signal.SIGTERM,lambda *_:os._exit(0)); M={**h.SimpleHTTPRequestHandler.extensions_map,'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.js':'application/javascript; charset=utf-8','.json':'application/json; charset=utf-8','.svg':'image/svg+xml'}; H=type('H',(h.SimpleHTTPRequestHandler,),{'extensions_map':M,'end_headers':lambda s:(s.send_header('Cache-Control','no-store'),h.SimpleHTTPRequestHandler.end_headers(s))[-1],'log_message':lambda *a:None}); S=type('S',(h.ThreadingHTTPServer,),{'allow_reuse_address':True,'daemon_threads':True}); S(('127.0.0.1',int(sys.argv[1])),H).serve_forever()" "%PORT%"
exit /b %ERRORLEVEL%

:serve_node
set "CHOSEN_PORT="
for /f %%P in ('node -e "const n=require('net'),h=process.argv[1],a=Number(process.argv[2]),b=Number(process.argv[3]);(function k(p){if(p===b+1)process.exit(1);const c=n.connect({host:h,port:p},function(){c.destroy();k(p+1)});c.on('error',function(){const s=n.createServer();s.once('error',function(){k(p+1)});s.listen(p,h,function(){s.close(function(){console.log(p);process.exit(0)})})})})(a)" 127.0.0.1 %PORT% %MAX_PORT%') do set "CHOSEN_PORT=%%P"

if not defined CHOSEN_PORT (
    echo [✗] Lỗi: Không tìm thấy cổng trống trong khoảng %PORT%..%MAX_PORT%.
    exit /b 1
)
if not "%CHOSEN_PORT%"=="%PORT%" (
    echo ! Cổng %PORT% đang bận — tự động chuyển sang cổng trống %CHOSEN_PORT%.
)
set "PORT=%CHOSEN_PORT%"

echo ============================================================
echo   Đang chạy Game 2D CFG -^> CNF ^& CYK ^(Node.js^) tại:
echo     http://localhost:%PORT%/present.html   (ban day du: /index.html)
echo   Nhấn Ctrl+C để dừng máy chủ.
echo ============================================================

if "%NO_OPEN%"=="0" (
    start "" "http://localhost:%PORT%/present.html"
)

node -e "const h=require('http'),f=require('fs'),p=require('path');const M={'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.js':'application/javascript; charset=utf-8','.json':'application/json; charset=utf-8','.svg':'image/svg+xml','.png':'image/png','.ico':'image/x-icon'};const root=process.cwd(),port=Number(process.argv[1]);process.on('SIGINT',function(){process.exit(0)});process.on('SIGTERM',function(){process.exit(0)});h.createServer(function(q,r){let u='/';try{u=decodeURIComponent((q.url||'/').split('?')[0])}catch(_){r.writeHead(400,{'Cache-Control':'no-store'});r.end('Bad Request');return}if(u==='/')u='/index.html';const fp=p.resolve(root,'.'+u);if(fp!==root&&!fp.startsWith(root+p.sep)){r.writeHead(403,{'Cache-Control':'no-store'});r.end('Forbidden');return}f.stat(fp,function(e,st){const t=(!e&&st.isDirectory())?p.join(fp,'index.html'):fp;f.readFile(t,function(err,buf){if(err){r.writeHead(404,{'Cache-Control':'no-store','Content-Type':'text/plain; charset=utf-8'});r.end('404 Not Found');return}const ext=p.extname(t).toLowerCase();r.writeHead(200,{'Cache-Control':'no-store','Content-Type':M[ext]||'application/octet-stream'});r.end(q.method==='HEAD'?undefined:buf)})})}).listen(port,'127.0.0.1');" "%PORT%"
exit /b %ERRORLEVEL%

:run_tests
if exist ".venv\Scripts\pytest.exe" (
    ".venv\Scripts\pytest.exe"
    exit /b %ERRORLEVEL%
)
where pytest >nul 2>&1
if not errorlevel 1 (
    pytest
    exit /b %ERRORLEVEL%
)
if defined PY_EXE (
    %PY_EXE% %PY_ARGS% -m pytest
    exit /b %ERRORLEVEL%
)
echo [✗] Lỗi: Không tìm thấy pytest. Hãy chạy setup.bat trước!
exit /b 1
