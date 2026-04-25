import annotationlib
import contextlib

# Test if we can put a ForwardRef in a set
try:
    f = annotationlib.ForwardRef("User", module="app.models")
    s = {f}
except TypeError:
    pass


# Now let's try with a 'cell' involved.
# A cell is usually in __closure__
def outer():
    x = "User"

    def inner():
        return annotationlib.ForwardRef(x, module="app.models")

    return inner


f2_func = outer()
f2 = f2_func()
with contextlib.suppress(TypeError):
    s = {f2}
