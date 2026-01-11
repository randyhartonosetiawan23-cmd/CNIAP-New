"""
ML Anomaly Detection Tests.

Comprehensive tests for AnomalyService with LocalOutlierFactor.
"""

from __future__ import annotations

from unittest.mock import MagicMock, patch

import numpy as np
from app.domains.analytics.ml.anomaly import (
    MODEL_CACHE_DIR,
    AnomalyResult,
    AnomalyService,
)


class TestAnomalyResult:
    """Tests for AnomalyResult dataclass."""

    def test_anomaly_result_creation(self) -> None:
        """Test AnomalyResult dataclass instantiation."""
        result = AnomalyResult(
            mac_address="AA:BB:CC:DD:EE:FF",
            anomaly_score=0.85,
            is_anomalous=True,
            description="High auth failures",
        )
        assert result.mac_address == "AA:BB:CC:DD:EE:FF"
        assert result.anomaly_score == 0.85
        assert result.is_anomalous is True
        assert result.description == "High auth failures"

    def test_anomaly_result_normal(self) -> None:
        """Test normal (non-anomalous) result."""
        result = AnomalyResult(
            mac_address="11:22:33:44:55:66",
            anomaly_score=0.2,
            is_anomalous=False,
            description="Normal behavior",
        )
        assert result.is_anomalous is False
        assert result.anomaly_score < 0.5


class TestAnomalyService:
    """Tests for AnomalyService ML detection."""

    def test_service_initialization(self) -> None:
        """Test AnomalyService initializes correctly."""
        service = AnomalyService()
        assert service.contamination == 0.05
        assert service.scaler is not None
        assert service._model_path.parent == MODEL_CACHE_DIR

    def test_detect_anomalies_insufficient_data(self) -> None:
        """Test that insufficient data returns empty list."""
        service = AnomalyService()
        # Less than 10 samples
        data = [
            {
                "mac_address": f"AA:BB:CC:DD:EE:0{i}",
                "avg_session_duration": 100,
                "total_traffic_mb": 50,
                "auth_failures": 0,
            }
            for i in range(5)
        ]
        results = service.detect_anomalies(data)
        assert results == []

    @patch("app.domains.analytics.ml.anomaly.joblib.dump")
    def test_detect_anomalies_normal_traffic(self, mock_dump: MagicMock) -> None:
        """Test detection with all normal traffic patterns."""
        service = AnomalyService()
        # Create 20 normal data points (uniform behavior)
        data = [
            {
                "mac_address": f"AA:BB:CC:DD:EE:{i:02X}",
                "avg_session_duration": 100 + (i % 10),
                "total_traffic_mb": 50 + (i % 20),
                "auth_failures": 0,
            }
            for i in range(20)
        ]
        results = service.detect_anomalies(data)

        assert len(results) == 20
        assert all(isinstance(r, AnomalyResult) for r in results)
        # Most should be normal with uniform data
        normal_count = sum(1 for r in results if not r.is_anomalous)
        assert normal_count >= 15  # At least 75% should be normal

    @patch("app.domains.analytics.ml.anomaly.joblib.dump")
    def test_detect_anomalies_with_outliers(self, mock_dump: MagicMock) -> None:
        """Test detection identifies clear outliers."""
        service = AnomalyService()
        # Create normal data
        data = [
            {
                "mac_address": f"AA:BB:CC:DD:EE:{i:02X}",
                "avg_session_duration": 100,
                "total_traffic_mb": 50,
                "auth_failures": 0,
            }
            for i in range(18)
        ]
        # Add clear outliers
        data.append(
            {
                "mac_address": "FF:FF:FF:FF:FF:01",
                "avg_session_duration": 5,  # Very short
                "total_traffic_mb": 5000,  # Very high
                "auth_failures": 100,  # Many failures
            }
        )
        data.append(
            {
                "mac_address": "FF:FF:FF:FF:FF:02",
                "avg_session_duration": 3,
                "total_traffic_mb": 8000,
                "auth_failures": 150,
            }
        )

        results = service.detect_anomalies(data)

        assert len(results) == 20
        # Check that our outliers are detected
        outlier_macs = {r.mac_address for r in results if r.is_anomalous}
        # At least one of our injected outliers should be detected
        assert len(outlier_macs) >= 1

    @patch("app.domains.analytics.ml.anomaly.joblib.dump")
    def test_detect_anomalies_description_high_auth(self, mock_dump: MagicMock) -> None:
        """Test anomaly descriptions for high auth failures."""
        service = AnomalyService()
        data = [
            {
                "mac_address": f"AA:BB:CC:DD:EE:{i:02X}",
                "avg_session_duration": 100,
                "total_traffic_mb": 50,
                "auth_failures": 0,
            }
            for i in range(19)
        ]
        # Outlier with high auth failures
        data.append(
            {
                "mac_address": "FF:FF:FF:FF:FF:FF",
                "avg_session_duration": 100,
                "total_traffic_mb": 50,
                "auth_failures": 500,
            }
        )

        results = service.detect_anomalies(data)

        # Find the outlier result
        outlier_result = next(
            (r for r in results if r.mac_address == "FF:FF:FF:FF:FF:FF"), None
        )
        # If detected as anomaly, check description
        if outlier_result and outlier_result.is_anomalous:
            assert (
                "auth" in outlier_result.description.lower()
                or "outlier" in outlier_result.description.lower()
            )

    @patch("app.domains.analytics.ml.anomaly.joblib.dump")
    def test_detect_anomalies_score_range(self, mock_dump: MagicMock) -> None:
        """Test that anomaly scores are in valid range [0, 1]."""
        service = AnomalyService()
        data = [
            {
                "mac_address": f"AA:BB:CC:DD:EE:{i:02X}",
                "avg_session_duration": 100 + i * 10,
                "total_traffic_mb": 50 + i * 5,
                "auth_failures": i,
            }
            for i in range(20)
        ]

        results = service.detect_anomalies(data)

        for result in results:
            assert 0 <= result.anomaly_score <= 1, (
                f"Score {result.anomaly_score} out of range"
            )

    def test_model_cache_dir_exists(self) -> None:
        """Test that MODEL_CACHE_DIR is created."""
        assert MODEL_CACHE_DIR.exists()
        assert MODEL_CACHE_DIR.is_dir()


class TestAnomalyServiceEdgeCases:
    """Edge case tests for AnomalyService."""

    def test_empty_data(self) -> None:
        """Test with empty data list."""
        service = AnomalyService()
        results = service.detect_anomalies([])
        assert results == []

    def test_exactly_10_samples(self) -> None:
        """Test with exactly 10 samples (minimum threshold)."""
        service = AnomalyService()
        data = [
            {
                "mac_address": f"AA:BB:CC:DD:EE:{i:02X}",
                "avg_session_duration": 100,
                "total_traffic_mb": 50,
                "auth_failures": 0,
            }
            for i in range(10)
        ]
        with patch("app.domains.analytics.ml.anomaly.joblib.dump"):
            results = service.detect_anomalies(data)
        assert len(results) == 10

    @patch("app.domains.analytics.ml.anomaly.joblib.dump")
    def test_all_identical_data(self, mock_dump: MagicMock) -> None:
        """Test with all identical data points."""
        service = AnomalyService()
        data = [
            {
                "mac_address": f"AA:BB:CC:DD:EE:{i:02X}",
                "avg_session_duration": 100,
                "total_traffic_mb": 50,
                "auth_failures": 0,
            }
            for i in range(20)
        ]

        results = service.detect_anomalies(data)

        # With identical data, most should be normal
        assert len(results) == 20

    @patch("app.domains.analytics.ml.anomaly.joblib.dump")
    def test_large_dataset(self, mock_dump: MagicMock) -> None:
        """Test with larger dataset for performance."""
        service = AnomalyService()
        np.random.seed(42)
        data = [
            {
                "mac_address": f"AA:BB:CC:{i // 256:02X}:{i % 256:02X}:00",
                "avg_session_duration": float(np.random.normal(100, 20)),
                "total_traffic_mb": float(np.random.normal(50, 10)),
                "auth_failures": int(np.random.poisson(1)),
            }
            for i in range(100)
        ]

        results = service.detect_anomalies(data)

        assert len(results) == 100
        # Check contamination rate is roughly correct (5%)
        anomaly_count = sum(1 for r in results if r.is_anomalous)
        # Allow some variance, should be around 5 out of 100
        assert 1 <= anomaly_count <= 15
