import asyncio
import numpy as np
import sys
from datetime import datetime, UTC

# Add app to path
sys.path.append("/home/ict-sysadmin/cniap-project/backend")

# [FIX] Import all models to ensure mapper initialization
from app.domains.radius.models import Nas
from app.domains.analytics.models.analytics_meta_model import AnalyticsModelRegistry
from app.domains.topology.models.topology import Site

from app.db.session import session_scope
from app.domains.ai.ml.training_service import ml_training_service
from app.domains.ai.ml.inference_service import ml_inference_service

async def validate_effectiveness():
    print("--- VALIDASI EFEKTIVITAS AI (DETEKSI ANOMALI) ---")
    
    # 1. Load trained model
    async with session_scope() as session:
        success_map = await ml_inference_service.load_models(session)
        if not success_map.get("isolation_forest"):
            print("Gagal memuat model Isolation Forest.")
            return

    # 2. Test Cases
    # Normal Data (Seeded baseline)
    # Fitur: [bytes_total, session_count, unique_users, sin_dow, cos_dow, weekend_flag]
    # Normal: ~1GB, 10 sessions, 1 user, Monday (dow=0)
    normal_data = np.array([[1024*1024*1024, 10, 1, 0.0, 1.0, 0.0]], dtype=np.float32)
    
    # Anomaly 1: Traffic Spike (100GB)
    spike_anomaly = np.array([[100*1024*1024*1024, 10, 1, 0.0, 1.0, 0.0]], dtype=np.float32)
    
    # Anomaly 2: Session Flood (5000 sessions)
    flood_anomaly = np.array([[1024*1024*1024, 5000, 1, 0.0, 1.0, 0.0]], dtype=np.float32)
    
    # 3. Run Inference
    test_cases = [
        ("Data Normal", normal_data),
        ("Traffic Spike (100GB)", spike_anomaly),
        ("Session Flood (5k sessions)", flood_anomaly)
    ]
    
    print(f"{'Test Case':<30} | {'Score':<10} | {'Status':<10}")
    print("-" * 55)
    
    for name, data in test_cases:
        # Isolation Forest decision_function
        # Higher score = more normal. Negative = anomaly.
        score = ml_inference_service._isolation_forest.decision_function(data)[0]
        is_anomaly = score < -0.05 # Threshold standard IF
        status = "ANOMALI" if is_anomaly else "NORMAL"
        print(f"{name:<30} | {score:10.4f} | {status:<10}")

    print("\n--- ANALISIS KESEHATAN MODEL ---")
    # Cek parameter model
    print(f"Algorithm: IsolationForest")
    print(f"Trees (n_estimators): {ml_inference_service._isolation_forest.n_estimators}")
    print(f"Contamination: {ml_inference_service._isolation_forest.contamination}")

if __name__ == "__main__":
    asyncio.run(validate_effectiveness())
