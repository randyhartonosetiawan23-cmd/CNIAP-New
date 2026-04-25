import sys
from datetime import UTC, datetime, timedelta

from jose import jwt

# Add /app to sys.path to import from app
sys.path.append("/app")

from app.core.config import settings


def create_access_token(data: dict, expires_delta: timedelta | None = None):
    to_encode = data.copy()
    if expires_delta:
        expire = datetime.now(UTC) + expires_delta
    else:
        expire = datetime.now(UTC) + timedelta(minutes=15)
    to_encode.update({"exp": expire})
    return jwt.encode(
        to_encode, settings.SECRET_KEY.get_secret_value(), algorithm=settings.ALGORITHM,
    )


# Data from the expired token
# sub: 4240d9aa-feb0-4835-89e6-8708979e4904
# type: access
# iss: campus-nms
# aud: ["nms-frontend", "nms-mobile"]

data = {
    "sub": "4240d9aa-feb0-4835-89e6-8708979e4904",
    "type": "access",
    "iss": "campus-nms",
    "aud": ["nms-frontend", "nms-mobile"],
    "jti": "manual_token_" + datetime.now().isoformat(),
    "iat": datetime.now(UTC),
    "nbf": datetime.now(UTC),
    "ver": 4,
}

token = create_access_token(data, expires_delta=timedelta(days=1))
