
try:
    import annotationlib
    f = annotationlib.ForwardRef('User', module='app.models')
    h = hash(f)
except ImportError:
    pass
except TypeError:
    pass
except Exception:
    pass

