import annotationlib


def outer():
    x = 1

    def my_func():
        return x

    return my_func


f = outer()
try:
    # Try to create a ForwardRef with an owner that has a closure
    fr = annotationlib.ForwardRef("User", module="app.models", owner=f)
    h = hash(fr)
    s = {fr}
except TypeError:
    pass
except Exception:
    pass
