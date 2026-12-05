@echo off
setlocal
title Aniimax local server
cd /d "%~dp0" || goto :failed
if not exist "web\pkg\aniimax.js" goto :missing
if not exist "web\pkg\aniimax_bg.wasm" goto :missing
python -c "import sys; sys.exit(sys.version_info < (3, 8))" >nul 2>&1
if not errorlevel 1 (
    set "runner=python"
    goto :run
)
py -3 -c "import sys; sys.exit(sys.version_info < (3, 8))" >nul 2>&1
if errorlevel 1 (
    echo Install Python 3.8 or newer for Windows and enable python or the py launcher.
    goto :failed
)
set "runner=py -3"
:run
%runner% -c "import pathlib,sys; source=pathlib.Path(sys.argv[1]).read_bytes().split(b'# PYTHON START'+b' #',1)[1]; exec(compile(source,sys.argv[1],'exec'))" "%~f0"
if errorlevel 1 goto :failed
exit /b 0
:missing
echo The browser package is missing or incomplete. Build web\pkg before starting Aniimax.
:failed
pause
exit /b 1
# PYTHON START #
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import os
import threading
import urllib.request

root = Path("web").resolve()
address = ("127.0.0.1", 8080)
url = "http://%s:%d" % address

def open_browser():
    try:
        os.startfile(url)
    except OSError:
        print("Open " + url + " in your browser.")

try:
    server = ThreadingHTTPServer(address, partial(SimpleHTTPRequestHandler, directory=str(root)), bind_and_activate=False)
    # Windows socket reuse can let two servers bind the same port.
    server.allow_reuse_address = False
    server.server_bind()
    server.server_activate()
except OSError as error:
    server.server_close()
    try:
        opener = urllib.request.build_opener(urllib.request.ProxyHandler({}))
        for name in ("index.html", "pkg/aniimax.js", "pkg/aniimax_bg.wasm"):
            expected = (root / name).read_bytes()
            with opener.open(url + "/" + name, timeout=3) as response:
                if response.read(len(expected) + 1) != expected:
                    raise ValueError("different content")
    except (OSError, ValueError) as probe_error:
        print("Cannot start Aniimax on port 8080:", error)
        print("Close the program using that port and try again.")
        raise SystemExit(1) from probe_error
    open_browser()
else:
    print("Serving Aniimax at " + url + ". Keep this window open. Press Ctrl+C here to stop.", flush=True)
    threading.Timer(0.1, open_browser).start()
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
    finally:
        server.server_close()
