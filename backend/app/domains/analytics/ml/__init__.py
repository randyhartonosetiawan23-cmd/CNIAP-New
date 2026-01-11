
# Optional imports for ML services
# This allows the app to run in "Lightweight Mode" without numpy/pandas/scikit-learn

__all__ = []

try:
    from .anomaly import anomaly_service
    __all__.append("anomaly_service")
except ImportError:
    pass

try:
    from .clustering import clustering_service
    __all__.append("clustering_service")
except ImportError:
    pass

try:
    from .fingerprinting import fingerprinting_service
    __all__.append("fingerprinting_service")
except ImportError:
    pass

try:
    from .forecasting import forecasting_service
    __all__.append("forecasting_service")
except ImportError:
    pass

try:
    from .growth import growth_service
    __all__.append("growth_service")
except ImportError:
    pass

# Always available (Pure Python)
try:
    from .adaptive_forecast import forecaster
    __all__.append("forecaster")
except ImportError:
    pass
