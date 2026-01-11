# import pytest (removed for manual run)
import math
from app.domains.analytics.ml.adaptive_forecast import forecaster

def test_adaptive_prediction_seasonality():
    """Test if forecaster picks up basic seasonality."""
    # Create synthetic seasonal data (Sine wave + Linear Trend)
    # Season = 24 steps
    series = []
    for i in range(100):
        # Trend = 0.5 * i
        # Season = 10 * sin(i)
        val = (0.5 * i) + (10 * math.sin((i * 2 * math.pi) / 24))
        series.append(val)
        
    preds, lowers, uppers = forecaster.predict(series, n_preds=3)
    
    assert len(preds) == 3
    
    # Check if prediction follows trend and season
    next_t = 100
    expected = (0.5 * next_t) + (10 * math.sin((next_t * 2 * math.pi) / 24))
    
    # Prediction should be reasonably close to expected (within 10%)
    print(f"Predicted: {preds[0]}, Expected: {expected}")
    assert abs(preds[0] - expected) < 5.0 # Tolerance
    
    # Check bounds
    assert lowers[0] < preds[0] < uppers[0]

def test_adaptive_anomaly_detection():
    """Test if a spike is detected as outside bounds."""
    # Stable baseline
    series = [100.0] * 50
    
    # Predict next
    preds, lowers, uppers = forecaster.predict(series, n_preds=1)
    
    predicted = preds[0]
    upper = uppers[0]
    
    # Introduce Spike
    spike_val = 200.0
    
    assert spike_val > upper, f"Spike {spike_val} should be > Upper Bound {upper}"

def test_fallback_logic():
    """Test fallback to simple smoothing for short series."""
    short_series = [10.0, 12.0, 11.0, 13.0] # < 48
    
    preds, lowers, uppers = forecaster.predict(short_series, n_preds=1)
    
    assert len(preds) == 1
    # Simple smoothing usually predicts close to last value
    assert 10.0 < preds[0] < 14.0
