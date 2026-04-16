import sys
import annotationlib

def outer():
    x = 1
    def my_func():
        return x
    return my_func

f = outer()
try:
    # Try to create a ForwardRef with an owner that has a closure
    fr = annotationlib.ForwardRef('User', module='app.models', owner=f)
    print(f"ForwardRef with owner: {fr}")
    print(f"Owner: {fr.owner}")
    h = hash(fr)
    print(f"Hash: {h}")
    s = {fr}
    print("SUCCESS")
except TypeError as e:
    print(f"FAILED: {e}")
except Exception as e:
    print(f"ERROR: {type(e).__name__}: {e}")
