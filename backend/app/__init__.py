# [PATCH] Python 3.14 Compatibility Initializer
# This ensures that any import of the 'app' package automatically applies
# critical fixes for ForwardRef and issubclass behavior in Python 3.14.
try:
    from app.patch_314 import apply_patch

    apply_patch()
except ImportError:
    # If we are running a script from a subfolder and 'app' is not in path
    # this might fail, but entrypoints usually handle path setup.
    pass
except Exception:
    import logging
    logging.getLogger("app").exception("patch.init.failed")
