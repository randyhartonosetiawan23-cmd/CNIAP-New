import os
import sys

# Add current dir to path
sys.path.append(os.getcwd())

from tests.test_adaptive_forecast import (
    test_adaptive_anomaly_detection,
    test_adaptive_prediction_seasonality,
    test_fallback_logic,
)


def run_tests() -> None:
    print("Running test_adaptive_prediction_seasonality...")
    try:
        test_adaptive_prediction_seasonality()
        print("PASS")
    except Exception as e:
        print(f"FAIL: {e}")
        import traceback

        traceback.print_exc()

    print("\nRunning test_adaptive_anomaly_detection...")
    try:
        test_adaptive_anomaly_detection()
        print("PASS")
    except Exception as e:
        print(f"FAIL: {e}")
        import traceback

        traceback.print_exc()

    print("\nRunning test_fallback_logic...")
    try:
        test_fallback_logic()
        print("PASS")
    except Exception as e:
        print(f"FAIL: {e}")
        import traceback

        traceback.print_exc()


if __name__ == "__main__":
    run_tests()
