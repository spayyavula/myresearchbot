"""ResearchClaw Desktop Build Script.

Usage:
    python desktop/build.py              # Full build (frontend + PyInstaller + NSIS)
    python desktop/build.py --skip-frontend   # Skip npm build
    python desktop/build.py --skip-installer  # Skip NSIS installer
    python desktop/build.py --dev             # Dev mode (no UPX, debug enabled)
"""

from __future__ import annotations

import argparse
import os
import shutil
import subprocess
import sys
from pathlib import Path

# Paths
DESKTOP_DIR = Path(__file__).parent
PROJECT_ROOT = DESKTOP_DIR.parent
CONSOLE_DIR = PROJECT_ROOT / "console"
CONSOLE_DIST = CONSOLE_DIR / "dist"
SPEC_FILE = DESKTOP_DIR / "researchclaw.spec"
DIST_DIR = DESKTOP_DIR / "dist"
INSTALLER_DIR = DESKTOP_DIR / "installer"


def _run(cmd: list[str], cwd: Path | None = None, check: bool = True) -> int:
    """Run a command with live output."""
    print(f"\n{'='*60}")
    print(f"  Running: {' '.join(cmd)}")
    print(f"  CWD:     {cwd or os.getcwd()}")
    print(f"{'='*60}\n")
    result = subprocess.run(cmd, cwd=cwd)
    if check and result.returncode != 0:
        print(f"\nERROR: Command failed with exit code {result.returncode}")
        sys.exit(result.returncode)
    return result.returncode


def step_check_prerequisites() -> None:
    """Verify required tools are installed."""
    print("\n[1/5] Checking prerequisites...")

    # Python packages
    missing = []
    for pkg in ["pyinstaller", "webview", "pystray", "PIL"]:
        try:
            __import__(pkg)
        except ImportError:
            missing.append(pkg)

    if missing:
        pkg_names = {
            "pyinstaller": "pyinstaller",
            "webview": "pywebview",
            "pystray": "pystray",
            "PIL": "Pillow",
        }
        install_cmd = "pip install " + " ".join(pkg_names.get(m, m) for m in missing)
        print(f"  Missing packages: {missing}")
        print(f"  Installing: {install_cmd}")
        _run([sys.executable, "-m", "pip", "install"] +
             [pkg_names.get(m, m) for m in missing])

    # Node.js
    if shutil.which("node") is None:
        print("  WARNING: Node.js not found. Frontend build will be skipped.")
    else:
        print(f"  Node.js: {shutil.which('node')}")

    # NSIS (optional)
    makensis = shutil.which("makensis")
    if makensis:
        print(f"  NSIS: {makensis}")
    else:
        print("  WARNING: NSIS not found. Installer step will be skipped.")
        print("  Download from: https://nsis.sourceforge.io/Download")

    print("  Prerequisites OK.")


def step_build_frontend(skip: bool = False) -> None:
    """Build the React frontend."""
    print("\n[2/5] Building frontend...")

    if skip:
        print("  Skipped (--skip-frontend).")
        return

    if not (CONSOLE_DIR / "package.json").exists():
        print("  ERROR: console/package.json not found.")
        sys.exit(1)

    if shutil.which("npm") is None:
        print("  WARNING: npm not found, skipping frontend build.")
        return

    _run(["npm", "ci"], cwd=CONSOLE_DIR)
    _run(["npm", "run", "build"], cwd=CONSOLE_DIR)

    if not (CONSOLE_DIST / "index.html").exists():
        print("  ERROR: Frontend build failed — no index.html in console/dist/")
        sys.exit(1)

    print("  Frontend built successfully.")


def step_clean_heavy_deps() -> None:
    """Remove unused heavy dependencies from the environment before freezing."""
    print("\n[3/5] Cleaning unused heavy dependencies...")

    for pkg in ["transformers", "onnxruntime", "torch", "torchvision", "torchaudio"]:
        result = _run(
            [sys.executable, "-m", "pip", "uninstall", "-y", pkg],
            check=False,
        )
        if result == 0:
            print(f"  Removed: {pkg}")

    print("  Done.")


def step_pyinstaller() -> None:
    """Run PyInstaller to create the frozen application."""
    print("\n[4/5] Running PyInstaller...")

    if DIST_DIR.exists():
        print(f"  Cleaning previous build: {DIST_DIR}")
        shutil.rmtree(DIST_DIR)

    _run(
        ["pyinstaller", str(SPEC_FILE), "--noconfirm", "--clean"],
        cwd=DESKTOP_DIR,
    )

    exe_path = DIST_DIR / "ResearchClaw" / "ResearchClaw.exe"
    if not exe_path.exists():
        print(f"  ERROR: Expected output not found: {exe_path}")
        sys.exit(1)

    # Report size
    total_size = sum(
        f.stat().st_size for f in (DIST_DIR / "ResearchClaw").rglob("*") if f.is_file()
    )
    print(f"  Build complete: {exe_path}")
    print(f"  Total size: {total_size / 1024 / 1024:.1f} MB (uncompressed)")


def step_nsis_installer(skip: bool = False) -> None:
    """Build the NSIS installer."""
    print("\n[5/5] Building NSIS installer...")

    if skip:
        print("  Skipped (--skip-installer).")
        return

    makensis = shutil.which("makensis")
    if makensis is None:
        print("  NSIS not found — skipping installer build.")
        print("  You can still distribute the desktop/dist/ResearchClaw/ folder directly.")
        return

    nsi_file = INSTALLER_DIR / "researchclaw.nsi"
    _run([makensis, str(nsi_file)], cwd=INSTALLER_DIR)

    # Find output
    for f in INSTALLER_DIR.glob("ResearchClaw-Setup-*.exe"):
        size_mb = f.stat().st_size / 1024 / 1024
        print(f"  Installer created: {f}")
        print(f"  Installer size: {size_mb:.1f} MB")
        break
    else:
        print("  WARNING: Installer EXE not found after build.")


def main() -> None:
    parser = argparse.ArgumentParser(description="Build ResearchClaw Desktop")
    parser.add_argument("--skip-frontend", action="store_true",
                        help="Skip npm build (use existing console/dist/)")
    parser.add_argument("--skip-installer", action="store_true",
                        help="Skip NSIS installer creation")
    parser.add_argument("--skip-clean", action="store_true",
                        help="Skip removing heavy unused dependencies")
    parser.add_argument("--dev", action="store_true",
                        help="Dev build (skip installer, keep debug)")
    args = parser.parse_args()

    if args.dev:
        args.skip_installer = True

    print("=" * 60)
    print("  ResearchClaw Desktop Build")
    print("=" * 60)

    step_check_prerequisites()
    step_build_frontend(skip=args.skip_frontend)
    if not args.skip_clean:
        step_clean_heavy_deps()
    step_pyinstaller()
    step_nsis_installer(skip=args.skip_installer)

    print("\n" + "=" * 60)
    print("  BUILD COMPLETE")
    print("=" * 60)
    print(f"\n  Portable app:  {DIST_DIR / 'ResearchClaw' / 'ResearchClaw.exe'}")
    if not args.skip_installer:
        for f in INSTALLER_DIR.glob("ResearchClaw-Setup-*.exe"):
            print(f"  Installer:     {f}")
    print()


if __name__ == "__main__":
    main()
