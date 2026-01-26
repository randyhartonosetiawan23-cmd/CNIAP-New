import os

# ruff: noqa: PTH109
import sys

# Add project root to sys.path
sys.path.append(os.getcwd())

from app.main import app

for route in app.routes:
    if hasattr(route, 'path'):
        methods = getattr(route, 'methods', None)
