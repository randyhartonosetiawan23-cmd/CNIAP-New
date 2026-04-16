import sys
import os

# Set up environment for app imports
sys.path.append("backend")

from app.main import app
from fastapi.openapi.utils import get_openapi

def inspect_models():
    # Trigger OpenAPI generation
    try:
        from fastapi.openapi.utils import get_openapi
        openapi_schema = get_openapi(
            title=app.title,
            version=app.version,
            openapi_version=app.openapi_version,
            description=app.description,
            routes=app.routes,
        )
        print("OpenAPI generated successfully (unexpectedly).")
    except TypeError as e:
        print(f"Captured expected error: {e}")
        
        # Now let's find WHICH route or model causes it
        for route in app.routes:
            try:
                # Try to generate spec for just this route
                get_openapi(
                    title="temp",
                    version="1",
                    routes=[route]
                )
            except TypeError:
                print(f"Error found in route: {getattr(route, 'path', 'unknown')}")
                if hasattr(route, 'endpoint'):
                    print(f"Endpoint: {route.endpoint}")

inspect_models()
