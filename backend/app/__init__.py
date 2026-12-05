import sys

if sys.version_info < (3, 15):
    raise RuntimeError(
        f"Systema Nomina requires Python 3.15+, but this environment runs {sys.version.split()[0]}. "
        "Delete the backend/.venv folder and run `uv sync` so uv installs the pinned Python (see .python-version)."
    )
