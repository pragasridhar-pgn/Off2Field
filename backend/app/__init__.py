"""OFF2FIELD Python FastAPI application package."""
import sys
from pathlib import Path

# Ensure repository root is importable so `database` resolves cleanly when launched with `--app-dir backend`
_REPO_ROOT = str(Path(__file__).resolve().parents[2])
if _REPO_ROOT not in sys.path:
    sys.path.insert(0, _REPO_ROOT)
