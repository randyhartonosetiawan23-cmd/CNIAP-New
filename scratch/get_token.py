import os
import sys
from datetime import timedelta

sys.path.append(os.path.join(os.getcwd(), 'backend'))
from app.core.security import create_access_token

token = create_access_token(subject="admin_core")
print(token)
