import sys
try:
    import annotationlib
    print("annotationlib found")
    f = annotationlib.ForwardRef('User', module='app.models')
    print(f"ForwardRef: {f}")
    h = hash(f)
    print(f"ForwardRef is hashable: {h}")
except ImportError:
    print("annotationlib NOT found")
except TypeError as e:
    print(f"ForwardRef is NOT hashable: {e}")
except Exception as e:
    print(f"Unexpected error: {type(e).__name__}: {e}")

print(f"Python version: {sys.version}")
