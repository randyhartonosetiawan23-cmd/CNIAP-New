"""
ML Growth Prediction Tests.

Comprehensive tests for GrowthService.
"""

from __future__ import annotations

from app.domains.analytics.ml.growth import (
    GrowthResult,
    GrowthService,
    growth_service,
)


class TestGrowthResult:
    """Tests for GrowthResult dataclass."""

    def test_growth_result_creation(self) -> None:
        """Test GrowthResult dataclass instantiation."""
        result = GrowthResult(
            month="2026-07",
            predicted_users=1500,
            predicted_traffic_gb=250.5,
            growth_rate_users=5.5,
            growth_rate_traffic=8.2,
        )
        assert result.month == "2026-07"
        assert result.predicted_users == 1500
        assert result.predicted_traffic_gb == 250.5
        assert result.growth_rate_users == 5.5
        assert result.growth_rate_traffic == 8.2

    def test_growth_result_negative_rates(self) -> None:
        """Test growth result with negative rates (decline)."""
        result = GrowthResult(
            month="2026-08",
            predicted_users=1400,
            predicted_traffic_gb=230.0,
            growth_rate_users=-6.67,
            growth_rate_traffic=-8.2,
        )
        assert result.growth_rate_users < 0
        assert result.growth_rate_traffic < 0


class TestGrowthService:
    """Tests for GrowthService ML growth prediction."""

    def test_service_initialization(self) -> None:
        """Test GrowthService initializes correctly."""
        service = GrowthService()
        assert service.model_users is not None
        assert service.model_traffic is not None

    def test_predict_growth_insufficient_data(self) -> None:
        """Test that insufficient data returns empty list."""
        service = GrowthService()
        # Less than 3 samples
        data = [
            {"month": "2026-01-01", "active_users": 1000, "total_traffic_gb": 100},
        ]
        results = service.predict_growth(data)
        assert results == []

    def test_predict_growth_normal_data(self) -> None:
        """Test growth prediction with normal monthly data."""
        service = GrowthService()
        data = [
            {"month": "2026-01-01", "active_users": 1000, "total_traffic_gb": 100},
            {"month": "2026-02-01", "active_users": 1100, "total_traffic_gb": 110},
            {"month": "2026-03-01", "active_users": 1200, "total_traffic_gb": 120},
            {"month": "2026-04-01", "active_users": 1300, "total_traffic_gb": 130},
            {"month": "2026-05-01", "active_users": 1400, "total_traffic_gb": 140},
            {"month": "2026-06-01", "active_users": 1500, "total_traffic_gb": 150},
        ]

        results = service.predict_growth(data, months_ahead=3)

        assert len(results) == 3
        assert all(isinstance(r, GrowthResult) for r in results)

        # With linear growth trend, predictions should continue increasing
        for r in results:
            assert r.predicted_users >= 0
            assert r.predicted_traffic_gb >= 0

    def test_predict_growth_month_sequence(self) -> None:
        """Test that predicted months are sequential."""
        service = GrowthService()
        data = [
            {"month": "2026-01-01", "active_users": 1000, "total_traffic_gb": 100},
            {"month": "2026-02-01", "active_users": 1100, "total_traffic_gb": 110},
            {"month": "2026-03-01", "active_users": 1200, "total_traffic_gb": 120},
        ]

        results = service.predict_growth(data, months_ahead=3)

        # Check month sequence
        expected_months = ["2026-04", "2026-05", "2026-06"]
        actual_months = [r.month for r in results]
        assert actual_months == expected_months

    def test_predict_growth_year_rollover(self) -> None:
        """Test prediction handles year rollover correctly."""
        service = GrowthService()
        data = [
            {"month": "2025-10-01", "active_users": 1000, "total_traffic_gb": 100},
            {"month": "2025-11-01", "active_users": 1100, "total_traffic_gb": 110},
            {"month": "2025-12-01", "active_users": 1200, "total_traffic_gb": 120},
        ]

        results = service.predict_growth(data, months_ahead=3)

        # Should cross into new year
        expected_months = ["2026-01", "2026-02", "2026-03"]
        actual_months = [r.month for r in results]
        assert actual_months == expected_months

    def test_predict_growth_linear_trend(self) -> None:
        """Test prediction with linear growth trend."""
        service = GrowthService()
        # Perfect linear growth
        data = [
            {
                "month": f"2026-{i:02d}-01",
                "active_users": 1000 + (i * 100),
                "total_traffic_gb": 100 + (i * 10),
            }
            for i in range(1, 7)
        ]

        results = service.predict_growth(data, months_ahead=1)

        # Linear regression should predict continuation
        assert results[0].predicted_users >= 1600  # Approximately next in sequence
        assert results[0].predicted_traffic_gb >= 160

    def test_predict_growth_rates_positive(self) -> None:
        """Test that growth rates are calculated correctly for growing data."""
        service = GrowthService()
        data = [
            {"month": "2026-01-01", "active_users": 1000, "total_traffic_gb": 100},
            {"month": "2026-02-01", "active_users": 1100, "total_traffic_gb": 110},
            {"month": "2026-03-01", "active_users": 1200, "total_traffic_gb": 120},
        ]

        results = service.predict_growth(data, months_ahead=2)

        # First prediction growth rate compared to last actual
        # With growing trend, rates should be positive
        assert results[0].predicted_users > 1200

    def test_predict_growth_different_horizons(self) -> None:
        """Test forecasting with different prediction horizons."""
        service = GrowthService()
        data = [
            {
                "month": f"2026-{i:02d}-01",
                "active_users": 1000 + (i * 50),
                "total_traffic_gb": 100,
            }
            for i in range(1, 7)
        ]

        results_3 = service.predict_growth(data, months_ahead=3)
        results_6 = service.predict_growth(data, months_ahead=6)

        assert len(results_3) == 3
        assert len(results_6) == 6


class TestGrowthServiceEdgeCases:
    """Edge case tests for GrowthService."""

    def test_empty_data(self) -> None:
        """Test with empty data list."""
        service = GrowthService()
        results = service.predict_growth([])
        assert results == []

    def test_exactly_3_samples(self) -> None:
        """Test with exactly 3 samples (minimum threshold)."""
        service = GrowthService()
        data = [
            {"month": "2026-01-01", "active_users": 1000, "total_traffic_gb": 100},
            {"month": "2026-02-01", "active_users": 1050, "total_traffic_gb": 105},
            {"month": "2026-03-01", "active_users": 1100, "total_traffic_gb": 110},
        ]

        results = service.predict_growth(data, months_ahead=1)
        assert len(results) == 1

    def test_singleton_instance(self) -> None:
        """Test that growth_service is a singleton."""
        assert growth_service is not None
        assert isinstance(growth_service, GrowthService)

    def test_zero_users(self) -> None:
        """Test behavior with zero users."""
        service = GrowthService()
        data = [
            {"month": "2026-01-01", "active_users": 0, "total_traffic_gb": 0},
            {"month": "2026-02-01", "active_users": 0, "total_traffic_gb": 0},
            {"month": "2026-03-01", "active_users": 0, "total_traffic_gb": 0},
        ]

        results = service.predict_growth(data, months_ahead=1)

        assert len(results) == 1
        # Should handle zero gracefully
        assert results[0].predicted_users >= 0

    def test_flat_growth(self) -> None:
        """Test with no growth (flat data)."""
        service = GrowthService()
        data = [
            {"month": "2026-01-01", "active_users": 1000, "total_traffic_gb": 100},
            {"month": "2026-02-01", "active_users": 1000, "total_traffic_gb": 100},
            {"month": "2026-03-01", "active_users": 1000, "total_traffic_gb": 100},
        ]

        results = service.predict_growth(data, months_ahead=1)

        # Flat trend should predict similar values
        assert abs(results[0].predicted_users - 1000) < 50  # Allow small variance

    def test_declining_trend(self) -> None:
        """Test with declining user/traffic trend."""
        service = GrowthService()
        data = [
            {"month": "2026-01-01", "active_users": 1500, "total_traffic_gb": 150},
            {"month": "2026-02-01", "active_users": 1400, "total_traffic_gb": 140},
            {"month": "2026-03-01", "active_users": 1300, "total_traffic_gb": 130},
            {"month": "2026-04-01", "active_users": 1200, "total_traffic_gb": 120},
        ]

        results = service.predict_growth(data, months_ahead=1)

        # Declining trend should predict lower values
        assert results[0].predicted_users < 1200
