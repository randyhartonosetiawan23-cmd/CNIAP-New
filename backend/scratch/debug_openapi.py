import sys
import os
import traceback

# Set up environment for app imports
sys.path.append("backend")

# Set dummy env vars
os.environ["FIRST_SUPERUSER_USERNAME"] = "admin"
os.environ["FIRST_SUPERUSER_PASSWORD"] = "adminpassword"
os.environ["FIRST_SUPERUSER_EMAIL"] = "admin@example.com"
os.environ["SECRET_KEY"] = "asecretkeythatislongenoughforsecurity"
os.environ["POSTGRES_SERVER"] = "localhost"
os.environ["POSTGRES_USER"] = "postgres"
os.environ["POSTGRES_DB"] = "cniap"
os.environ["POSTGRES_PASSWORD"] = "postgrespassword"
os.environ["REDIS_HOST"] = "localhost"
os.environ["RABBITMQ_HOST"] = "localhost"
os.environ["RADIUS_SECRET"] = "aradiussecretthatislongenough"
os.environ["PORTAL_HMAC_SECRET"] = "aportalhmacsecretthatislongenough"

from app.main import app
from fastapi.openapi.utils import get_openapi

def inspect_models():
    # We want to find which model has an unhashable annotation
    for route in app.routes:
        if hasattr(route, "endpoint"):
            print(f"Checking route: {route.path}")
            try:
                get_openapi(
                    title="temp",
                    version="1",
                    routes=[route]
                )
            except TypeError as e:
                print(f"Error in {route.path}: {e}")
                # If it's a TypeError, let's try to find the field
                if hasattr(route, "dependant"):
                    # This is complex, let's try to get ALL fields from the route
                    pass
                # Breakdown the error further if needed
                break 

if __name__ == "__main__":
    inspect_models()
