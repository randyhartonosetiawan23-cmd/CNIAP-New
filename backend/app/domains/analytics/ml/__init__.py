# Optional imports for ML services
# This allows the app to run in "Lightweight Mode" without numpy/pandas/scikit-learn
# NOTE: These imports look unused but are re-exported via __all__ for use by other modules

__all__: list[str] = []

try:
    from .profiling_service import profiling_service as profiling_service

    __all__.append("profiling_service")
except ImportError:
    pass

try:
    from .clustering import clustering_service as clustering_service

    __all__.append("clustering_service")
except ImportError:
    pass

try:
    from .fingerprinting import (
        fingerprinting_service as fingerprinting_service,
    )

    __all__.append("fingerprinting_service")
except ImportError:
    pass

try:
    from .forecasting import forecasting_service as forecasting_service

    __all__.append("forecasting_service")
except ImportError:
    pass

try:
    from .growth import growth_service as growth_service

    __all__.append("growth_service")
except ImportError:
    pass

# Always available (Pure Python)
try:
    from .adaptive_forecast import forecaster as forecaster

    __all__.append("forecaster")
except ImportError:
    pass

