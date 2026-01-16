"""
Device Anomaly Detection Service - LocalOutlierFactor Backend.

[HIERARCHY] This is a LOW-LEVEL ML backend for device-specific detection.
For high-level anomaly detection with Rust Engine integration,
use app.domains.ai.services.anomaly_service.AnomalyDetectionService instead.

[ML] Uses LocalOutlierFactor for density-based anomaly detection.
[PERF] Implements joblib caching for model persistence.
[MIGRATION] Uses Polars for high-performance data processing.
"""

from __future__ import annotations

import tempfile
from dataclasses import dataclass
from pathlib import Path

import joblib
import numpy as np
import polars as pl
from sklearn.neighbors import LocalOutlierFactor
from sklearn.preprocessing import StandardScaler
from structlog import get_logger

logger = get_logger("ml.anomaly")

# [PERF] Cache directory for trained models (secure cross-platform)
MODEL_CACHE_DIR = Path(tempfile.gettempdir()) / "ml_cache"
MODEL_CACHE_DIR.mkdir(exist_ok=True)


@dataclass
class AnomalyResult:
    mac_address: str
    anomaly_score: float
    is_anomalous: bool
    description: str


class AnomalyService:
    """
    ML Service for Anomaly Detection.

    [UPGRADE] Changed from IsolationForest to LocalOutlierFactor.
    LOF is better for network traffic patterns where "normal" varies by context.
    """

    def __init__(self) -> None:
        self.contamination = 0.05
        self.scaler = StandardScaler()
        self._model_path = MODEL_CACHE_DIR / "anomaly_lof.pkl"
        self._scaler_path = MODEL_CACHE_DIR / "anomaly_scaler.pkl"

    def detect_anomalies(self, device_data: list[dict]) -> list[AnomalyResult]:
        """
        Detect anomalous devices based on traffic patterns.

        :param device_data: List of dicts with 'mac_address', 'avg_session_duration', 'total_traffic_mb', 'auth_failures'
        """
        if len(device_data) < 10:
            logger.warning(
                "Insufficient data for anomaly detection", count=len(device_data)
            )
            return []

        # [POLARS] Create DataFrame
        df = pl.DataFrame(device_data)
        features = ["avg_session_duration", "total_traffic_mb", "auth_failures"]

        # [POLARS] Select features and convert to numpy (zero-copy when possible)
        X = df.select(features).to_numpy()

        # Normalize features for LOF
        X_scaled = self.scaler.fit_transform(X)

        # LOF with novelty=False for training on the same data
        model = LocalOutlierFactor(
            n_neighbors=min(20, len(device_data) - 1),
            contamination=self.contamination,
            novelty=False,
        )

        predictions = model.fit_predict(X_scaled)
        scores = model.negative_outlier_factor_

        # Cache scaler
        joblib.dump(self.scaler, self._scaler_path)

        # [POLARS] Pre-calculate quantiles (native Polars - much faster than pandas)
        q95_auth = df["auth_failures"].quantile(0.95) or 0.0
        q95_traf = df["total_traffic_mb"].quantile(0.95) or 0.0
        q05_dur = df["avg_session_duration"].quantile(0.05) or 0.0

        # Format Results
        results = []
        rows = df.to_dicts()

        for idx, (pred, score) in enumerate(zip(predictions, scores, strict=False)):
            is_anomalous = pred == -1
            row = rows[idx]

            description = "Normal behavior"
            if is_anomalous:
                reasons = []
                if row["auth_failures"] > q95_auth:
                    reasons.append("High auth failures")
                if row["total_traffic_mb"] > q95_traf:
                    reasons.append("Excessive traffic")
                if row["avg_session_duration"] < q05_dur:
                    reasons.append("Short session bursts")

                description = (
                    f"Anomaly detected: {', '.join(reasons)}"
                    if reasons
                    else "Statistical outlier (density-based)"
                )

            normalized_score = float(np.clip((score + 2) / 2, 0, 1))

            results.append(
                AnomalyResult(
                    mac_address=row["mac_address"],
                    anomaly_score=round(normalized_score, 4),
                    is_anomalous=is_anomalous,
                    description=description,
                )
            )

        anomalies_count = sum(1 for r in results if r.is_anomalous)
        logger.info(
            "Anomaly detection completed",
            anomalies=anomalies_count,
            total=len(results),
            algorithm="LocalOutlierFactor",
        )
        return results


anomaly_service = AnomalyService()
