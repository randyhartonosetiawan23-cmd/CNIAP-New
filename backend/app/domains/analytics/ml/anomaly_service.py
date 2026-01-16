"""
Anomaly Detection Service (Unsupervised Logic) - Isolation Forest Backend.

[HIERARCHY] This is a LOW-LEVEL ML backend. For high-level anomaly detection,
use app.domains.ai.services.anomaly_service.AnomalyDetectionService instead.

[ML] Uses Isolation Forest to detect outliers in network usage / session data.
[PERF] Optimized with Polars for data wrangling.
"""

from __future__ import annotations

from dataclasses import dataclass
from typing import Any

import polars as pl
from sklearn.ensemble import IsolationForest
from structlog import get_logger

logger = get_logger("ml.anomaly")


@dataclass
class AnomalyResult:
    entity_id: str
    is_anomaly: bool
    score: float  # -1.0 (most anomalous) to 1.0 (most normal)
    details: dict[str, Any]


class AnomalyDetectionService:
    """
    ML Service for detecting network anomalies.
    Uses unsupervised learning (Isolation Forest) - no labels required.
    """

    def __init__(self) -> None:
        # Contamination = expected proportion of outliers (e.g. 1%)
        self.model = IsolationForest(
            contamination=0.01,
            random_state=42,
            n_jobs=-1,  # Parallelize
            bootstrap=False,
        )

    def detect_anomalies(
        self,
        data: list[dict[str, Any]],
        features: list[str] | None = None,
    ) -> list[AnomalyResult]:
        """
        Detect anomalies in a batch of data.

        :param data: List of dicts, e.g. [{"username": "alice", "bytes_total": 100, ...}]
        :param features: List of numerical keys to use for detection.
        """
        if not data:
            return []

        if not features:
            features = ["bytes_total", "duration_seconds", "packets_total"]

        # [POLARS] Preprocessing
        try:
            df = pl.DataFrame(data)

            # Defensive: Fill nulls
            df = df.fill_null(0)

            # Extract Feature Matrix
            # Verify columns exist first
            valid_features = [f for f in features if f in df.columns]
            if len(valid_features) != len(features):
                logger.warning(
                    "ml.anomaly.missing_features",
                    expected=features,
                    found=valid_features,
                )

            if not valid_features:
                logger.error("ml.anomaly.no_valid_features")
                return []

            X = df.select(valid_features).to_numpy()

            # [SCIKIT] Train & Predict (Transductive)
            # -1 = Anomaly, 1 = Normal
            preds = self.model.fit_predict(X)
            # Score: lower is more anomalous
            scores = self.model.decision_function(X)

            results: list[AnomalyResult] = []

            # We assume 'username' or 'entity_id' or 'id' is the identifier
            id_col = "username" if "username" in df.columns else "id"
            if id_col not in df.columns:
                # Fallback to index if no ID
                df = df.with_row_index("id")
                id_col = "id"

            for i, (pred, score) in enumerate(zip(preds, scores, strict=False)):
                is_anomaly = pred == -1

                # Only log/return interesting results or all?
                # Let's return all, caller filters.

                # Extract original row data for context
                row_data = df.row(i, named=True)
                entity_id = str(row_data.get(id_col, f"row_{i}"))

                results.append(
                    AnomalyResult(
                        entity_id=entity_id,
                        is_anomaly=is_anomaly,
                        score=float(score),
                        details={
                            "features": {f: row_data[f] for f in valid_features},
                            "raw_score": float(score),  # Negative values are anomalies
                        },
                    )
                )

            # Audit log summary
            anomaly_count = sum(1 for r in results if r.is_anomaly)
            if anomaly_count > 0:
                logger.warning(
                    "ml.anomaly.detected",
                    count=anomaly_count,
                    total=len(results),
                    ratio=round(anomaly_count / len(results), 4),
                )

            return results

        except Exception as e:
            logger.exception("ml.anomaly.error", error=str(e))
            return []


anomaly_service = AnomalyDetectionService()
