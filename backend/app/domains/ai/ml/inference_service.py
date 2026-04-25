"""
ML Inference Service — Runtime Model Serving.

[ENTERPRISE] Serves trained models for real-time prediction.

This is the READ side of the ML pipeline (CQRS pattern):
    - Training Service (WRITE): Trains models nightly → saves to file + registry
    - Inference Service (READ): Loads active models → serves predictions

Model Loading Strategy:
    1. On startup: Load active models from registry
    2. Lazy loading: Load on first request if not pre-loaded
    3. Hot-reload: Check registry version periodically, reload if newer

Memory Budget:
    - IsolationForest: ~5-20 MB
    - LOF: ~5-20 MB
    - LSTM Forecast: ~2-5 MB
    - LSTM Autoencoder: ~1-3 MB
    - Total: ~30-60 MB (well within 2.3 GB available)

[SECURE SDLC] Models loaded only from trusted local paths.
"""

from datetime import UTC, datetime
from typing import Any

import numpy as np
from structlog import get_logger

logger = get_logger("ai.ml.inference")


class MLInferenceService:
    """
    [ENTERPRISE] Real-time ML Inference Service.

    Loads trained models and provides prediction APIs.
    Thread-safe, singleton instance.
    """

    def __init__(self) -> None:
        # Cached loaded models
        self._isolation_forest: Any = None
        self._lof_model: Any = None
        self._traffic_lstm: Any = None
        self._anomaly_autoencoder: Any = None

        # [NEW] ONNX Runtime Sessions for Tier 3
        self._lstm_session: Any = None
        self._ae_session: Any = None

        # Model metadata
        self._if_version: str | None = None
        self._lstm_version: str | None = None
        self._ae_version: str | None = None
        self._lstm_metadata: dict[str, Any] = {}
        self._ae_metadata: dict[str, Any] = {}

        # Scaler cache
        self._lstm_scaler: Any = None
        self._ae_scaler: Any = None

        self._last_registry_check: datetime | None = None
        self._models_loaded = False

    # ==========================================================================
    # MODEL LOADING
    # ==========================================================================

    async def load_models(self, session: Any) -> dict[str, bool]:
        """Load all active models from registry.

        Returns:
            Dict of model_name → loaded (bool)
        """
        from app.domains.ai.ml.persistence import model_persistence

        result = {}

        # Load IsolationForest
        try:
            info = await model_persistence.get_active_model_info(
                session,
                "anomaly",
                name_prefix="isolation_forest",
            )
            if info and info.get("file_path"):
                import joblib

                self._isolation_forest = joblib.load(info["file_path"])
                self._if_version = info["version"]
                result["isolation_forest"] = True
                logger.info(
                    "ai.ml.inference.loaded",
                    model="isolation_forest",
                    version=info["version"],
                )
            else:
                result["isolation_forest"] = False
        except Exception as e:
            logger.warning(
                "ai.ml.inference.load_failed",
                model="isolation_forest",
                error=str(e),
            )
            result["isolation_forest"] = False

        # Load LOF
        try:
            info = await model_persistence.get_active_model_info(
                session,
                "anomaly",
                name_prefix="local_outlier_factor",
            )
            if info and info.get("file_path"):
                import joblib

                self._lof_model = joblib.load(info["file_path"])
                result["local_outlier_factor"] = True
            else:
                result["local_outlier_factor"] = False
        except Exception as e:
            logger.warning("ai.ml.inference.load_failed", model="lof", error=str(e))
            result["local_outlier_factor"] = False

        # Load LSTM Forecast
        try:
            info = await model_persistence.get_active_model_info(
                session,
                "forecast",
                name_prefix="traffic_lstm",
            )
            if info and info.get("file_path"):
                from app.domains.ai.ml.networks import TrafficLSTM, is_torch_available

                if is_torch_available():
                    metadata = info.get("parameters", {})
                    loaded = model_persistence.load_pytorch_model(
                        TrafficLSTM,
                        "traffic_lstm",
                        info["version"],
                        subdirectory="forecast",
                        n_features=metadata.get("n_features", 6),
                        hidden_size=metadata.get("hidden_size", 64),
                        num_layers=metadata.get("num_layers", 2),
                        dropout=metadata.get("dropout", 0.2),
                        forecast_horizon=metadata.get("forecast_horizon", 7),
                    )
                    if loaded:
                        self._traffic_lstm, self._lstm_metadata = loaded
                        self._lstm_version = info["version"]

                        # Load scaler
                        from app.domains.ai.ml.networks import FeatureScaler

                        scaler_dict = model_persistence.load_scaler(
                            "traffic_lstm",
                            info["version"],
                            subdirectory="forecast",
                        )
                        if scaler_dict:
                            self._lstm_scaler = FeatureScaler.from_dict(scaler_dict)

                        result["traffic_lstm"] = True
                    else:
                        result["traffic_lstm"] = False

                    # [NEW] Attempt loading ONNX Session for optimized inference
                    self._lstm_session = model_persistence.load_onnx_session(
                        "traffic_lstm",
                        info["version"],
                        subdirectory="forecast",
                    )
                else:
                    result["traffic_lstm"] = False
            else:
                result["traffic_lstm"] = False
        except Exception as e:
            logger.warning("ai.ml.inference.load_failed", model="lstm", error=str(e))
            result["traffic_lstm"] = False

        # Load Anomaly Autoencoder
        try:
            info = await model_persistence.get_active_model_info(
                session,
                "anomaly",
                name_prefix="anomaly_autoencoder",
            )
            if info and info.get("file_path"):
                from app.domains.ai.ml.networks import (
                    AnomalyAutoencoder,
                    is_torch_available,
                )

                if is_torch_available():
                    metadata = info.get("parameters", {})
                    loaded = model_persistence.load_pytorch_model(
                        AnomalyAutoencoder,
                        "anomaly_autoencoder",
                        info["version"],
                        subdirectory="anomaly",
                        n_features=metadata.get("n_features", 6),
                        hidden_size=metadata.get("hidden_size", 32),
                        num_layers=metadata.get("num_layers", 1),
                        dropout=metadata.get("dropout", 0.1),
                    )
                    if loaded:
                        self._anomaly_autoencoder, self._ae_metadata = loaded
                        self._ae_version = info["version"]

                        from app.domains.ai.ml.networks import FeatureScaler

                        scaler_dict = model_persistence.load_scaler(
                            "anomaly_autoencoder",
                            info["version"],
                            subdirectory="anomaly",
                        )
                        if scaler_dict:
                            self._ae_scaler = FeatureScaler.from_dict(scaler_dict)

                        result["anomaly_autoencoder"] = True
                    else:
                        result["anomaly_autoencoder"] = False

                    # [NEW] Attempt loading ONNX Session for optimized inference
                    self._ae_session = model_persistence.load_onnx_session(
                        "anomaly_autoencoder",
                        info["version"],
                        subdirectory="anomaly",
                    )
                else:
                    result["anomaly_autoencoder"] = False
            else:
                result["anomaly_autoencoder"] = False
        except Exception as e:
            logger.warning(
                "ai.ml.inference.load_failed",
                model="autoencoder",
                error=str(e),
            )
            result["anomaly_autoencoder"] = False

        self._models_loaded = True
        self._last_registry_check = datetime.now(UTC)

        loaded_count = sum(1 for v in result.values() if v)
        logger.info(
            "ai.ml.inference.models_loaded",
            loaded=loaded_count,
            total=len(result),
            details=result,
        )
        return result

    # ==========================================================================
    # ANOMALY DETECTION (Tier 2: Persistent IsolationForest + LOF)
    # ==========================================================================

    def detect_anomalies_persistent(
        self,
        data: np.ndarray,
    ) -> list[dict[str, Any]]:
        """Detect anomalies using persistent IsolationForest + LOF ensemble.

        This REPLACES the stateless detect_anomalies() in anomaly_service.py.

        Args:
            data: Feature matrix (n_samples, n_features)

        Returns:
            List of dicts with: index, is_anomaly, if_score, lof_score, ensemble_score
        """
        results = []

        if data.ndim == 1:
            data = data.reshape(1, -1)

        # IsolationForest predictions
        if_scores = None
        if_predictions = None
        if self._isolation_forest is not None:
            try:
                if_predictions = self._isolation_forest.predict(data)
                if_scores = self._isolation_forest.decision_function(data)
            except Exception as e:
                logger.warning("ai.ml.inference.if_failed", error=str(e))

        # LOF predictions
        lof_scores = None
        lof_predictions = None
        if self._lof_model is not None:
            try:
                lof_predictions = self._lof_model.predict(data)
                lof_scores = self._lof_model.decision_function(data)
            except Exception as e:
                logger.warning("ai.ml.inference.lof_failed", error=str(e))

        for i in range(len(data)):
            # Ensemble: anomaly if BOTH models agree, or if only one model available
            if_anomaly = (
                bool(if_predictions[i] == -1) if if_predictions is not None else False
            )
            lof_anomaly = (
                bool(lof_predictions[i] == -1) if lof_predictions is not None else False
            )

            if if_predictions is not None and lof_predictions is not None:
                # Both available: ensemble (majority vote)
                is_anomaly = if_anomaly and lof_anomaly  # Conservative: both must agree
                # Ensemble score: average of normalized scores
                ensemble_score = (
                    (float(if_scores[i]) if if_scores is not None else 0.0)
                    + (float(lof_scores[i]) if lof_scores is not None else 0.0)
                ) / 2.0
            elif if_predictions is not None:
                is_anomaly = if_anomaly
                ensemble_score = float(if_scores[i]) if if_scores is not None else 0.0
            elif lof_predictions is not None:
                is_anomaly = lof_anomaly
                ensemble_score = float(lof_scores[i]) if lof_scores is not None else 0.0
            else:
                is_anomaly = False
                ensemble_score = 0.0

            results.append(
                {
                    "index": i,
                    "is_anomaly": is_anomaly,
                    "if_score": float(if_scores[i]) if if_scores is not None else None,
                    "lof_score": float(lof_scores[i])
                    if lof_scores is not None
                    else None,
                    "ensemble_score": round(ensemble_score, 6),
                    "model_version": self._if_version,
                },
            )

        return results

    # ==========================================================================
    # TRAFFIC FORECASTING (Tier 3: LSTM)
    # ==========================================================================

    def forecast_traffic(
        self,
        recent_data: np.ndarray,
    ) -> dict[str, Any] | None:
        """Forecast traffic using trained LSTM model.

        Args:
            recent_data: Recent traffic data (seq_len, n_features)
                         Must match training features

        Returns:
            Dict with predictions and metadata, or None if model unavailable
        """
        if self._traffic_lstm is None:
            logger.debug("ai.ml.inference.lstm_not_loaded")
            return None

        from app.domains.ai.ml.networks import is_torch_available

        if not is_torch_available():
            return None

        import torch

        try:
            # Scale input
            if self._lstm_scaler is not None and self._lstm_scaler.is_fitted:
                scaled = self._lstm_scaler.transform(recent_data)
            else:
                scaled = recent_data

            # Prepare input (add batch dimension and ensure float32)
            x_np = scaled.astype(np.float32)
            if x_np.ndim == 2:
                x_np = np.expand_dims(x_np, axis=0)

            # [TIER 3] Preferred: ONNX Inference
            if self._lstm_session is not None:
                try:
                    inputs = {self._lstm_session.get_inputs()[0].name: x_np}
                    prediction = self._lstm_session.run(None, inputs)[0]
                    pred_values = prediction.squeeze(0)
                    logger.debug("ai.ml.inference.onnx_executed", model="traffic_lstm")
                except Exception as e:
                    logger.warning(
                        "ai.ml.inference.onnx_failed",
                        model="traffic_lstm",
                        error=str(e),
                    )
                    # Fallback to PyTorch below
                    pred_values = None
            else:
                pred_values = None

            # [FALLBACK] PyTorch Inference
            if pred_values is None and self._traffic_lstm is not None:
                import torch

                x_torch = torch.from_numpy(x_np)
                self._traffic_lstm.eval()
                with torch.no_grad():
                    prediction = self._traffic_lstm(x_torch)
                pred_values = prediction.squeeze(0).numpy()
                logger.debug("ai.ml.inference.pytorch_executed", model="traffic_lstm")

            if pred_values is None:
                return None

            # Inverse scale the predictions (they predict feature 0 = bytes_total)
            if self._lstm_scaler is not None and self._lstm_scaler.is_fitted:
                min_val = self._lstm_scaler.min_vals[0]
                max_val = self._lstm_scaler.max_vals[0]
                pred_values = pred_values * (max_val - min_val) + min_val

            forecast_horizon = len(pred_values)

            return {
                "predictions": [
                    {
                        "day_offset": i + 1,
                        "predicted_bytes": float(pred_values[i]),
                        "predicted_mb": float(pred_values[i]) / 1_048_576,
                    }
                    for i in range(forecast_horizon)
                ],
                "model_version": self._lstm_version,
                "forecast_horizon_days": forecast_horizon,
                "generated_at": datetime.now(UTC).isoformat(),
            }

        except Exception as e:
            logger.exception("ai.ml.inference.lstm_failed", error=str(e))
            return None

    # ==========================================================================
    # DEEP ANOMALY DETECTION (Tier 3: LSTM Autoencoder)
    # ==========================================================================

    def detect_deep_anomalies(
        self,
        sequence_data: np.ndarray,
    ) -> dict[str, Any] | None:
        """Detect anomalies using LSTM Autoencoder reconstruction error.

        Args:
            sequence_data: Time-series data (seq_len, n_features)

        Returns:
            Dict with anomaly_score, is_anomaly, threshold, or None if unavailable
        """
        if self._anomaly_autoencoder is None:
            return None

        from app.domains.ai.ml.networks import is_torch_available

        if not is_torch_available():
            return None

        import torch

        try:
            # Scale
            if self._ae_scaler is not None and self._ae_scaler.is_fitted:
                scaled = self._ae_scaler.transform(sequence_data)
            else:
                scaled = sequence_data

            x_np = scaled.astype(np.float32)
            if x_np.ndim == 2:
                x_np = np.expand_dims(x_np, axis=0)

            score = None

            # [TIER 3] Preferred: ONNX Inference
            if self._ae_session is not None:
                try:
                    inputs = {self._ae_session.get_inputs()[0].name: x_np}
                    recontruction = self._ae_session.run(None, inputs)[0]
                    # Compute MSE manually from ONNX output
                    mse = np.mean((x_np - recontruction) ** 2, axis=(1, 2))
                    score = float(mse[0])
                    logger.debug(
                        "ai.ml.inference.onnx_executed",
                        model="anomaly_autoencoder",
                    )
                except Exception as e:
                    logger.warning(
                        "ai.ml.inference.onnx_failed",
                        model="anomaly_autoencoder",
                        error=str(e),
                    )
                    score = None

            # [FALLBACK] PyTorch Inference
            if score is None and self._anomaly_autoencoder is not None:
                import torch

                x_torch = torch.from_numpy(x_np)
                score = float(self._anomaly_autoencoder.anomaly_score(x_torch).item())
                logger.debug(
                    "ai.ml.inference.pytorch_executed",
                    model="anomaly_autoencoder",
                )

            if score is None:
                return None

            threshold = self._ae_metadata.get("anomaly_threshold", 0.1)

            return {
                "anomaly_score": round(score, 6),
                "threshold": round(threshold, 6),
                "is_anomaly": score > threshold,
                "severity": (
                    "critical"
                    if score > threshold * 3
                    else "high"
                    if score > threshold * 2
                    else "medium"
                    if score > threshold
                    else "low"
                ),
                "model_version": self._ae_version,
            }

        except Exception as e:
            logger.exception("ai.ml.inference.autoencoder_failed", error=str(e))
            return None

    # ==========================================================================
    # STATUS
    # ==========================================================================

    def get_status(self) -> dict[str, Any]:
        """Get inference service status."""
        return {
            "models_loaded": self._models_loaded,
            "isolation_forest": {
                "available": self._isolation_forest is not None,
                "version": self._if_version,
            },
            "local_outlier_factor": {
                "available": self._lof_model is not None,
            },
            "traffic_lstm": {
                "available": self._traffic_lstm is not None,
                "onnx_active": self._lstm_session is not None,
                "version": self._lstm_version,
            },
            "anomaly_autoencoder": {
                "available": self._anomaly_autoencoder is not None,
                "onnx_active": self._ae_session is not None,
                "version": self._ae_version,
            },
            "last_registry_check": (
                self._last_registry_check.isoformat()
                if self._last_registry_check
                else None
            ),
        }

    @property
    def has_persistent_models(self) -> bool:
        """Check if any persistent models are loaded."""
        return (
            self._isolation_forest is not None
            or self._traffic_lstm is not None
            or self._anomaly_autoencoder is not None
        )


# Singleton
ml_inference_service = MLInferenceService()
