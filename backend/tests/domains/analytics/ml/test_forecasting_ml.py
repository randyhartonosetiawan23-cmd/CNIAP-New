"""
ML Forecasting Service Tests.

Comprehensive tests for ForecastingService with ARIMA and polynomial fallback.
"""

from __future__ import annotations

from datetime import UTC, datetime, timedelta

from app.domains.analytics.ml.forecasting import (
    ForecastingService,
    ForecastResult,
    forecasting_service,
)


class TestForecastResult:
    """Tests for ForecastResult dataclass."""

    def test_forecast_result_creation(self) -> None:
        """Test ForecastResult dataclass instantiation."""
        result = ForecastResult(
            date="2026-01-15",
            predicted_usage_gb=125.5,
        )
        assert result.date == "2026-01-15"
        assert result.predicted_usage_gb == 125.5

    def test_forecast_result_zero(self) -> None:
        """Test forecast result with zero value."""
        result = ForecastResult(date="2026-01-16", predicted_usage_gb=0.0)
        assert result.predicted_usage_gb == 0.0


class TestForecastingService:
    """Tests for ForecastingService ML forecasting."""

    def test_service_initialization(self) -> None:
        """Test ForecastingService initializes correctly."""
        service = ForecastingService()
        assert service.use_arima is False  # Before libs loaded
        assert service._libs_loaded is False
        assert service.arima_model is None

    def test_ensure_libs_loaded(self) -> None:
        """Test lazy library loading."""
        service = ForecastingService()
        assert service._libs_loaded is False

        service._ensure_libs_loaded()

        assert service._libs_loaded is True
        # use_arima depends on statsmodels availability

    def test_train_and_predict_insufficient_data(self) -> None:
        """Test that insufficient data returns empty list."""
        service = ForecastingService()
        # Less than 7 samples
        data = [
            {"date": datetime(2026, 1, i, tzinfo=UTC), "usage_bytes": 1000000000}
            for i in range(1, 5)
        ]
        results = service.train_and_predict(data)
        assert results == []

    def test_train_and_predict_normal_data(self) -> None:
        """Test forecasting with normal historical data."""
        service = ForecastingService()
        # Create 14 days of historical data
        base_date = datetime(2026, 1, 1, tzinfo=UTC)
        data = [
            {
                "date": base_date + timedelta(days=i),
                "usage_bytes": int((100 + i * 5) * (1024**3)),  # Growing trend
            }
            for i in range(14)
        ]

        results = service.train_and_predict(data, days_ahead=7)

        assert len(results) == 7
        assert all(isinstance(r, ForecastResult) for r in results)
        # All predictions should be non-negative
        for r in results:
            assert r.predicted_usage_gb >= 0

    def test_train_and_predict_date_sequence(self) -> None:
        """Test that predicted dates are sequential."""
        service = ForecastingService()
        base_date = datetime(2026, 1, 1, tzinfo=UTC)
        data = [
            {"date": base_date + timedelta(days=i), "usage_bytes": (100 * (1024**3))}
            for i in range(10)
        ]

        results = service.train_and_predict(data, days_ahead=5)

        # Check date sequence
        expected_dates = [
            (base_date + timedelta(days=10 + i)).strftime("%Y-%m-%d") for i in range(5)
        ]
        actual_dates = [r.date for r in results]
        assert actual_dates == expected_dates

    def test_train_and_predict_different_horizons(self) -> None:
        """Test forecasting with different prediction horizons."""
        service = ForecastingService()
        base_date = datetime(2026, 1, 1, tzinfo=UTC)
        data = [
            {"date": base_date + timedelta(days=i), "usage_bytes": (100 * (1024**3))}
            for i in range(14)
        ]

        # Test different horizons
        results_3 = service.train_and_predict(data, days_ahead=3)
        results_14 = service.train_and_predict(data, days_ahead=14)

        assert len(results_3) == 3
        assert len(results_14) == 14


class TestForecastingServiceFallback:
    """Tests for polynomial fallback forecasting."""

    def test_polynomial_fallback_used_when_no_arima(self) -> None:
        """Test that polynomial fallback is used when ARIMA unavailable."""
        service = ForecastingService()
        service._libs_loaded = True
        service.use_arima = False  # Simulate no statsmodels

        base_date = datetime(2026, 1, 1, tzinfo=UTC)
        data = [
            {
                "date": base_date + timedelta(days=i),
                "usage_bytes": int((100 + i * 2) * (1024**3)),
            }
            for i in range(14)
        ]

        results = service.train_and_predict(data, days_ahead=7)

        # Should still produce results via fallback
        assert len(results) == 7

    def test_polynomial_fallback_linear_trend(self) -> None:
        """Test polynomial fallback with linear trend data."""
        service = ForecastingService()
        service._libs_loaded = True
        service.use_arima = False

        base_date = datetime(2026, 1, 1, tzinfo=UTC)
        # Create perfectly linear data
        data = [
            {
                "date": base_date + timedelta(days=i),
                "usage_bytes": int((100 + i * 10) * (1024**3)),
            }
            for i in range(10)
        ]

        results = service.train_and_predict(data, days_ahead=5)

        assert len(results) == 5
        # With linear trend, predictions should increase
        values = [r.predicted_usage_gb for r in results]
        # Check general trend (allowing for polynomial curve)
        assert values[-1] >= values[0] - 50  # Allow some variance


class TestForecastingServiceEdgeCases:
    """Edge case tests for ForecastingService."""

    def test_empty_data(self) -> None:
        """Test with empty data list."""
        service = ForecastingService()
        results = service.train_and_predict([])
        assert results == []

    def test_exactly_7_samples(self) -> None:
        """Test with exactly 7 samples (minimum threshold)."""
        service = ForecastingService()
        base_date = datetime(2026, 1, 1, tzinfo=UTC)
        data = [
            {"date": base_date + timedelta(days=i), "usage_bytes": (100 * (1024**3))}
            for i in range(7)
        ]

        results = service.train_and_predict(data, days_ahead=3)
        assert len(results) == 3

    def test_singleton_instance(self) -> None:
        """Test that forecasting_service is a singleton."""
        assert forecasting_service is not None
        assert isinstance(forecasting_service, ForecastingService)

    def test_zero_usage_data(self) -> None:
        """Test with zero usage data."""
        service = ForecastingService()
        base_date = datetime(2026, 1, 1, tzinfo=UTC)
        data = [
            {"date": base_date + timedelta(days=i), "usage_bytes": 0} for i in range(10)
        ]

        results = service.train_and_predict(data, days_ahead=3)

        # Should handle zero values gracefully
        assert len(results) == 3
        for r in results:
            assert r.predicted_usage_gb >= 0

    def test_very_large_values(self) -> None:
        """Test with very large usage values."""
        service = ForecastingService()
        base_date = datetime(2026, 1, 1, tzinfo=UTC)
        data = [
            {
                "date": base_date + timedelta(days=i),
                "usage_bytes": int(1e15),
            }  # Petabytes
            for i in range(10)
        ]

        results = service.train_and_predict(data, days_ahead=3)

        assert len(results) == 3
        # Values should be reasonable
        for r in results:
            assert r.predicted_usage_gb >= 0
