print("DEBUG: Starting import")  # noqa: T201
try:
    from app.core.config import settings

    print(f"DEBUG: Settings loaded. Env: {settings.ENVIRONMENT}")  # noqa: T201
    print("DEBUG: DB Engine imported")  # noqa: T201
    print("DEBUG: App imported")  # noqa: T201
except Exception as e:
    print(f"DEBUG: Error: {e}")  # noqa: T201
print("DEBUG: Finished")  # noqa: T201
