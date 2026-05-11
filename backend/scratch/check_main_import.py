import os
import sys

# Add the current directory to sys.path
sys.path.append(os.getcwd())

print("Attempting to import app.main...")
try:
    print("Successfully imported app.main")
except Exception as e:
    print(f"Error: {type(e).__name__}: {e!s}")
