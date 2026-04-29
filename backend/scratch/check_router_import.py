import sys
import os

# Add the current directory to sys.path
sys.path.append(os.getcwd())

try:
    from app.domains.radius import router
    print("Successfully imported radius router")
except SyntaxError as e:
    print(f"SyntaxError: {e.msg} at line {e.lineno}, offset {e.offset}")
except Exception as e:
    print(f"Error: {type(e).__name__}: {str(e)}")
