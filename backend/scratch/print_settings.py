import sys
sys.path.append("/app")
from app.core.config import settings

print("REDIS_DB:", settings.REDIS_DB)
print("REDIS_DB_GO:", settings.REDIS_DB_GO)
print("REDIS_DB_RUST:", settings.REDIS_DB_RUST)
print("REDIS_SSL:", settings.REDIS_SSL)
print("redis_url:", settings.redis_url)
