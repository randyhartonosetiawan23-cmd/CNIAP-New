import sys
import os
import annotationlib
from typing import Annotated

# Test if we can put a ForwardRef in a set
try:
    f = annotationlib.ForwardRef('User', module='app.models')
    s = {f}
    print("annotationlib.ForwardRef is hashable and can be a set element")
except TypeError as e:
    print(f"FAILED to put ForwardRef in set: {e}")

# Now let's try with a 'cell' involved.
# A cell is usually in __closure__
def outer():
    x = "User"
    def inner():
        return annotationlib.ForwardRef(x, module='app.models')
    return inner

f2_func = outer()
f2 = f2_func()
try:
    s = {f2}
    print("ForwardRef from closure is hashable")
except TypeError as e:
    print(f"FAILED to put ForwardRef from closure in set: {e}")

print(f"Python version: {sys.version}")
