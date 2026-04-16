from typing import ForwardRef
import sys

try:
    f = ForwardRef('User')
    h = hash(f)
    print(f"ForwardRef is hashable: {h}")
except TypeError as e:
    print(f"ForwardRef is NOT hashable: {e}")
except Exception as e:
    print(f"Unexpected error: {type(e).__name__}: {e}")

print(f"Python version: {sys.version}")
