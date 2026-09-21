# [DATE: 2026-09-21] [randyhartonosetiawan23@mhs.politala.ac.id]
# CHANGE  : Add a contract for an executable backend image default command.
# REASON  : The production image declared Gunicorn without installing it.
# IMPACT  : Backend container build and standalone startup regression coverage.
# REF     : BACKEND-IMAGE-RUNTIME-COMMAND-2026-09-21

"""Backend image runtime command contracts."""

from pathlib import Path


def test_backend_dockerfile_uses_installed_uvicorn_runtime() -> None:
    """The immutable image must start with an executable shipped in its venv."""
    dockerfile = Path(__file__).parents[1] / "Dockerfile"
    source = dockerfile.read_text(encoding="utf-8")

    assert 'CMD ["/app/.venv/bin/uvicorn", "app.main:app",' in source
    assert '"--host", "0.0.0.0",' in source
    assert '"--port", "8000",' in source
    assert '"--workers", "1",' in source
