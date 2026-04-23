import sys

# Set up environment for app imports
sys.path.append("backend")

from app.main import app


def inspect_models() -> None:
    # Trigger OpenAPI generation
    try:
        from fastapi.openapi.utils import get_openapi

        get_openapi(
            title=app.title,
            version=app.version,
            openapi_version=app.openapi_version,
            description=app.description,
            routes=app.routes,
        )
    except TypeError:
        # Now let's find WHICH route or model causes it
        for route in app.routes:
            try:
                # Try to generate spec for just this route
                get_openapi(
                    title="temp",
                    version="1",
                    routes=[route],
                )
            except TypeError:
                if hasattr(route, "endpoint"):
                    pass


inspect_models()
