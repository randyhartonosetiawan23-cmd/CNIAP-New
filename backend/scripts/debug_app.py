from app.core.config import settings
print(f"Env: {settings.ENVIRONMENT}")
from app.main import app
print(f"App: {app}")
print(f"Routes: {len(app.routes)}")
