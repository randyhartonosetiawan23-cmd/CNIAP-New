import sys
import os

# Add the current directory to sys.path
sys.path.append(os.getcwd())

print("Attempting to import app.main...")
try:
    from app.main import app
    print("Successfully imported app.main")
except Exception as e:
    print(f"Error: {type(e).__name__}: {str(e)}")
