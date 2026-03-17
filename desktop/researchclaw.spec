# -*- mode: python ; coding: utf-8 -*-
"""PyInstaller spec file for ResearchClaw Desktop.

Build with:
    cd desktop
    pyinstaller researchclaw.spec --noconfirm

Output: desktop/dist/ResearchClaw/ResearchClaw.exe
"""

import os
import sys
from pathlib import Path

block_cipher = None

# Project root (one level up from desktop/)
PROJECT_ROOT = Path(SPECPATH).parent
SRC_DIR = PROJECT_ROOT / "src"
CONSOLE_DIST = PROJECT_ROOT / "console" / "dist"

# Verify console is built
if not (CONSOLE_DIST / "index.html").exists():
    print("ERROR: Console not built. Run 'cd console && npm ci && npm run build' first.")
    sys.exit(1)


# ── Analysis ──────────────────────────────────────────────────────────────

a = Analysis(
    [str(Path(SPECPATH) / "researchclaw_desktop.py")],
    pathex=[str(SRC_DIR)],
    binaries=[],
    datas=[
        # React SPA build
        (str(CONSOLE_DIST), os.path.join("researchclaw", "console")),
        # Tokenizer assets (bundled vocab files — ~12MB)
        (
            str(SRC_DIR / "researchclaw" / "tokenizer"),
            os.path.join("researchclaw", "tokenizer"),
        ),
        # Agent prompt templates
        (
            str(SRC_DIR / "researchclaw" / "agents" / "md_files"),
            os.path.join("researchclaw", "agents", "md_files"),
        ),
        # Built-in skills
        (
            str(SRC_DIR / "researchclaw" / "agents" / "skills"),
            os.path.join("researchclaw", "agents", "skills"),
        ),
    ],
    hiddenimports=[
        # ── uvicorn internals (dynamically imported) ──
        "uvicorn",
        "uvicorn.logging",
        "uvicorn.loops",
        "uvicorn.loops.auto",
        "uvicorn.loops.asyncio",
        "uvicorn.protocols",
        "uvicorn.protocols.http",
        "uvicorn.protocols.http.auto",
        "uvicorn.protocols.http.h11_impl",
        "uvicorn.protocols.http.httptools_impl",
        "uvicorn.protocols.websockets",
        "uvicorn.protocols.websockets.auto",
        "uvicorn.protocols.websockets.wsproto_impl",
        "uvicorn.protocols.websockets.websockets_impl",
        "uvicorn.lifespan",
        "uvicorn.lifespan.on",
        "uvicorn.lifespan.off",
        # ── FastAPI / Starlette ──
        "fastapi",
        "starlette",
        "starlette.responses",
        "starlette.staticfiles",
        "starlette.middleware.cors",
        "multipart",
        "multipart.multipart",
        # ── SSE ──
        "sse_starlette",
        # ── ResearchClaw app ──
        "researchclaw.app._app",
        "researchclaw.app.routers.agent",
        "researchclaw.app.routers.automation",
        "researchclaw.app.routers.config",
        "researchclaw.app.routers.console",
        "researchclaw.app.routers.control",
        "researchclaw.app.routers.envs",
        "researchclaw.app.routers.local_models",
        "researchclaw.app.routers.mcp",
        "researchclaw.app.routers.ollama_models",
        "researchclaw.app.routers.papers",
        "researchclaw.app.routers.providers",
        "researchclaw.app.routers.skills",
        "researchclaw.app.routers.workspace",
        "researchclaw.app.crons.api",
        "researchclaw.app.runner.api",
        # ── Gateway ──
        "researchclaw.app.gateway.runtime",
        "researchclaw.app.gateway.ingress",
        "researchclaw.app.gateway.dispatch",
        "researchclaw.app.gateway.health",
        "researchclaw.app.gateway.auth",
        "researchclaw.app.gateway.schemas",
        # ── tiktoken ──
        "tiktoken",
        "tiktoken_ext",
        "tiktoken_ext.openai_public",
        # ── Research tools ──
        "arxiv",
        "semanticscholar",
        "pdfplumber",
        "PyPDF2",
        "bibtexparser",
        "scholarly",
        "feedparser",
        # ── Data analysis ──
        "pandas",
        "numpy",
        "scipy",
        "matplotlib",
        "matplotlib.backends.backend_agg",
        "tabulate",
        # ── Web / async ──
        "httpx",
        "httpx._transports",
        "httpx._transports.default",
        "anyio",
        "anyio._backends",
        "anyio._backends._asyncio",
        "h11",
        "websockets",
        "wsproto",
        # ── Config / utilities ──
        "click",
        "rich",
        "dotenv",
        "watchfiles",
        "pydantic",
        "pydantic_core",
        "yaml",
        "jinja2",
        "jinja2.ext",
        # ── pywebview ──
        "webview",
        # ── System tray ──
        "pystray",
        "PIL",
    ],
    excludes=[
        # ── Not imported in source code (saves ~500MB+) ──
        "transformers",
        "onnxruntime",
        "torch",
        "torchvision",
        "torchaudio",
        "tensorflow",
        "keras",
        "jax",
        "jaxlib",
        # ── Heavy transitive deps not needed ──
        "pyarrow",           # pandas optional, not used (~45MB)
        "grpc",              # google cloud transitive (~10MB)
        "grpcio",
        "google.cloud",
        "google.api_core",
        "opentelemetry",     # tracing, not needed (~5MB)
        "sphinx",            # doc generator pulled by scipy (~15MB)
        "docutils",
        "babel",
        "alabaster",
        "imagesize",
        "snowballstemmer",
        "selenium",          # pulled via scholarly (~11MB)
        "sounddevice",       # audio, not needed
        "sqlalchemy",        # DB ORM, not used
        "fsspec",            # remote filesystem, not needed
        # ── Dev tools ──
        "pytest",
        "black",
        "flake8",
        "pylint",
        "mypy",
        "pre_commit",
        "ruff",
        "isort",
        # ── Not needed in desktop ──
        "tkinter",
        "unittest",
        "doctest",
        "pdb",
        "lib2to3",
        "ensurepip",
        "venv",
    ],
    noarchive=False,
)

# ── PYZ (compressed Python modules) ──────────────────────────────────────

pyz = PYZ(a.pure, a.zipped_data, cipher=block_cipher)

# ── EXE ──────────────────────────────────────────────────────────────────

exe = EXE(
    pyz,
    a.scripts,
    [],
    exclude_binaries=True,      # Use --onedir mode (faster startup)
    name="ResearchClaw",
    debug=False,
    bootloader_ignore_signals=False,
    strip=False,
    upx=True,                   # Compress binaries with UPX if available
    console=False,              # No console window (GUI app)
    icon=os.path.join(SPECPATH, "icon.ico") if os.path.exists(os.path.join(SPECPATH, "icon.ico")) else None,
    # Windows version info
    version=os.path.join(SPECPATH, "version_info.txt") if os.path.exists(os.path.join(SPECPATH, "version_info.txt")) else None,
)

# ── COLLECT (--onedir output) ────────────────────────────────────────────

coll = COLLECT(
    exe,
    a.binaries,
    a.zipfiles,
    a.datas,
    strip=False,
    upx=True,
    name="ResearchClaw",
)
