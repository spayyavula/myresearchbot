"""ResearchClaw Desktop Application.

Launches the FastAPI backend in a background thread and opens
a native desktop window via pywebview (uses Edge WebView2 on Windows).
"""

from __future__ import annotations

import logging
import multiprocessing
import os
import signal
import socket
import sys
import threading
import time
from pathlib import Path

# ---------------------------------------------------------------------------
# Frozen-app helpers (PyInstaller)
# ---------------------------------------------------------------------------

def _is_frozen() -> bool:
    return getattr(sys, "frozen", False)


def _base_path() -> Path:
    """Return the base directory for bundled resources."""
    if _is_frozen():
        return Path(sys._MEIPASS)  # type: ignore[attr-defined]
    return Path(__file__).resolve().parent.parent


# ---------------------------------------------------------------------------
# Environment setup — must happen before importing researchclaw
# ---------------------------------------------------------------------------

def _setup_environment() -> None:
    """Configure environment variables for desktop mode."""
    base = _base_path()

    # Ensure the console dist is found by _app.py
    console_dist = base / "console" / "dist"
    if not console_dist.exists():
        console_dist = base / "researchclaw" / "console"

    # Working directory
    working_dir = os.environ.get(
        "RESEARCHCLAW_WORKING_DIR",
        str(Path.home() / ".researchclaw"),
    )
    os.environ.setdefault("RESEARCHCLAW_WORKING_DIR", working_dir)
    os.makedirs(working_dir, exist_ok=True)

    # Bind to localhost only
    os.environ.setdefault("RESEARCHCLAW_HOST", "127.0.0.1")

    # Suppress docs in production desktop mode
    if _is_frozen():
        os.environ.setdefault("RESEARCHCLAW_DOCS_ENABLED", "false")

    # tiktoken: use bundled cache if available
    tiktoken_cache = base / "tiktoken_cache"
    if tiktoken_cache.exists():
        os.environ.setdefault("TIKTOKEN_CACHE_DIR", str(tiktoken_cache))


# ---------------------------------------------------------------------------
# Port management
# ---------------------------------------------------------------------------

def _find_free_port(preferred: int = 8088) -> int:
    """Return *preferred* if available, otherwise pick a random free port."""
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
        try:
            s.bind(("127.0.0.1", preferred))
            return preferred
        except OSError:
            s.bind(("127.0.0.1", 0))
            return s.getsockname()[1]


def _wait_for_server(port: int, timeout: float = 30.0) -> bool:
    """Block until the FastAPI server responds on *port*."""
    import httpx

    deadline = time.monotonic() + timeout
    while time.monotonic() < deadline:
        try:
            r = httpx.get(f"http://127.0.0.1:{port}/api/health", timeout=1.0)
            if r.status_code == 200:
                return True
        except Exception:
            pass
        time.sleep(0.15)
    return False


# ---------------------------------------------------------------------------
# FastAPI server thread
# ---------------------------------------------------------------------------

_server_thread: threading.Thread | None = None
_server_port: int = 8088


def _start_server(port: int) -> None:
    """Run uvicorn in the current thread (called as a daemon thread target)."""
    import uvicorn

    uvicorn.run(
        "researchclaw.app._app:app",
        host="127.0.0.1",
        port=port,
        log_level="warning",
        # Disable reload and workers in desktop mode
        reload=False,
        workers=1,
    )


# ---------------------------------------------------------------------------
# System tray (optional — requires pystray + Pillow)
# ---------------------------------------------------------------------------

def _start_tray(window, port: int):
    """Create a system-tray icon so the app stays alive when minimised."""
    try:
        import pystray
        from PIL import Image

        icon_path = _base_path() / "desktop" / "icon.ico"
        if not icon_path.exists():
            icon_path = _base_path() / "icon.ico"
        if icon_path.exists():
            image = Image.open(str(icon_path))
        else:
            # Fallback: tiny red square
            image = Image.new("RGB", (64, 64), color=(41, 98, 255))

        def on_show(_icon, _item):
            window.show()

        def on_open_browser(_icon, _item):
            import webbrowser
            webbrowser.open(f"http://127.0.0.1:{port}")

        def on_quit(_icon, _item):
            _icon.stop()
            window.destroy()

        menu = pystray.Menu(
            pystray.MenuItem("Show Window", on_show, default=True),
            pystray.MenuItem("Open in Browser", on_open_browser),
            pystray.Menu.SEPARATOR,
            pystray.MenuItem("Quit ResearchClaw", on_quit),
        )

        icon = pystray.Icon("ResearchClaw", image, "ResearchClaw", menu)
        tray_thread = threading.Thread(target=icon.run, daemon=True)
        tray_thread.start()
        return icon
    except ImportError:
        logging.debug("pystray/Pillow not installed — skipping system tray")
        return None


# ---------------------------------------------------------------------------
# Auto-update check (non-blocking)
# ---------------------------------------------------------------------------

def _check_for_updates() -> dict | None:
    """Check GitHub releases for a newer version. Returns info or None."""
    try:
        import httpx
        from researchclaw.__version__ import __version__

        r = httpx.get(
            "https://api.github.com/repos/researchclaw/researchclaw/releases/latest",
            timeout=5.0,
            headers={"Accept": "application/vnd.github.v3+json"},
        )
        if r.status_code != 200:
            return None

        data = r.json()
        latest_tag = data.get("tag_name", "").lstrip("v")
        if latest_tag and latest_tag != __version__:
            return {
                "current": __version__,
                "latest": latest_tag,
                "url": data.get("html_url", ""),
                "name": data.get("name", ""),
            }
    except Exception:
        pass
    return None


# ---------------------------------------------------------------------------
# Splash / loading page
# ---------------------------------------------------------------------------

_LOADING_HTML = """
<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8">
<title>ResearchClaw</title>
<style>
  body {
    margin: 0; display: flex; align-items: center; justify-content: center;
    height: 100vh; background: #0f172a; color: #e2e8f0;
    font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;
  }
  .container { text-align: center; }
  h1 { font-size: 2rem; margin-bottom: 0.5rem; color: #60a5fa; }
  p { font-size: 1rem; opacity: 0.7; }
  .spinner {
    width: 40px; height: 40px; margin: 2rem auto;
    border: 4px solid rgba(96, 165, 250, 0.2);
    border-top-color: #60a5fa; border-radius: 50%;
    animation: spin 0.8s linear infinite;
  }
  @keyframes spin { to { transform: rotate(360deg); } }
</style>
</head>
<body>
<div class="container">
  <h1>ResearchClaw</h1>
  <div class="spinner"></div>
  <p>Starting research assistant...</p>
</div>
</body>
</html>
"""


# ---------------------------------------------------------------------------
# Main entry point
# ---------------------------------------------------------------------------

def main() -> None:
    multiprocessing.freeze_support()

    _setup_environment()

    global _server_port
    _server_port = _find_free_port(8088)

    # Start FastAPI in a daemon thread
    global _server_thread
    _server_thread = threading.Thread(
        target=_start_server,
        args=(_server_port,),
        daemon=True,
    )
    _server_thread.start()

    # Import pywebview
    try:
        import webview
    except ImportError:
        print(
            "pywebview is not installed. Install it with:\n"
            "  pip install pywebview\n"
            "Falling back to browser mode..."
        )
        if _wait_for_server(_server_port):
            import webbrowser
            webbrowser.open(f"http://127.0.0.1:{_server_port}")
            print(f"ResearchClaw is running at http://127.0.0.1:{_server_port}")
            print("Press Ctrl+C to stop.")
            try:
                _server_thread.join()
            except KeyboardInterrupt:
                pass
        else:
            print("ERROR: Server failed to start within 30 seconds.")
            sys.exit(1)
        return

    # Create window with loading screen first
    window = webview.create_window(
        title="ResearchClaw",
        html=_LOADING_HTML,
        width=1280,
        height=800,
        min_size=(900, 600),
        text_select=True,
    )

    def _on_loaded():
        """Called once the webview window is ready."""
        # Wait for the server
        if _wait_for_server(_server_port):
            window.load_url(f"http://127.0.0.1:{_server_port}")
        else:
            window.load_html(
                "<html><body style='background:#0f172a;color:#ef4444;"
                "display:flex;align-items:center;justify-content:center;"
                "height:100vh;font-family:sans-serif'>"
                "<div><h1>Startup Error</h1>"
                "<p>ResearchClaw server failed to start. Check logs at "
                "~/.researchclaw/researchclaw.log</p></div></body></html>"
            )

        # System tray
        _start_tray(window, _server_port)

        # Background update check
        update_info = _check_for_updates()
        if update_info:
            window.evaluate_js(
                f"console.log('Update available: v{update_info['latest']}')"
            )

    # Start webview (blocks until window closes)
    webview.start(
        _on_loaded,
        gui="edgechromium",  # Use Edge WebView2 on Windows
        debug=not _is_frozen(),
    )

    # Cleanup
    sys.exit(0)


if __name__ == "__main__":
    main()
