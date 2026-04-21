from typing import ForwardRef

try:
    f = ForwardRef('User')
    h = hash(f)
except TypeError:
    pass
except Exception:
    pass

