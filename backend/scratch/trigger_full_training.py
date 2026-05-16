import asyncio
import os
import sys
from datetime import datetime, UTC

# Add app to path
sys.path.append("/home/ict-sysadmin/cniap-project/backend")

# [FIX] Import all models to ensure mapper initialization
from app.domains.radius.models import Nas
from app.domains.analytics.models.analytics_meta_model import AnalyticsModelRegistry
from app.domains.topology.models.topology import Site

from app.domains.ai.ml.training_service import ml_training_service

async def run_full_training():
    print("--- MEMULAI FULL ML TRAINING PIPELINE (TIER 2 & TIER 3) ---")
    
    # run_full_training_pipeline mengelola session-nya sendiri
    results = await ml_training_service.run_full_training_pipeline(max_hours=1)
    
    print("\n--- HASIL TRAINING ---")
    # Hasil berada di results['phases']
    phases = results.get("phases", {})
    for model, result in phases.items():
        status = result.get("status", "unknown")
        print(f"- {model:<20}: {status}")
        if status == "success":
            metrics = result.get("metrics", {})
            print(f"  Metrics: {metrics}")
        elif status == "skipped":
            print(f"  Reason: {result.get('reason', 'n/a')}")

if __name__ == "__main__":
    # Ensure torch threads are limited
    try:
        import torch
        torch.set_num_threads(2)
    except ImportError:
        pass
        
    asyncio.run(run_full_training())
