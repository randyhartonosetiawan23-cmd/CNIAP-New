"""Adaptive Forecasting Engine - CNIAP Enterprise v2.3.0.

[DEPRECATION WARNING] This module is a FALLBACK implementation only.
The primary Holt-Winters implementation is in Rust Engine:
    rust_engine/src/prediction.rs

Use this Python implementation ONLY when:
    1. Rust Engine is unavailable
    2. Running in offline/isolated mode
    3. Unit testing without full stack

For production, always prefer: GET /api/v1/predictions (Rust Engine)

---

Purpose:
    Predictive Analytics using Triple Exponential Smoothing (Holt-Winters).
    Detects anomalies by comparing Actual vs Predicted values, accounting for:
    1. Level (Baseline)
    2. Trend (Growth/Decline)
    3. Seasonality (Daily/Weekly patterns)

Design:
    - Zero Dependency: Pure Python (math module only).
    - Lightweight: Optimized for embedded / container usage.
    - Robust: Fallbacks for insufficient data.

Reference:
    Holt-Winters Seasonal Method (Additive)

[SECURE SDLC] Maintained for resilience - graceful degradation pattern.
[ARCHITECTURE] Python (fallback) ←→ Rust (primary) - same algorithm, different perf.
"""

import math
import warnings


class AdaptiveForecaster:
    """Holt-Winters Forecaster (Additive).

    [DEPRECATION] Use Rust Engine /api/v1/predictions in production.
    This class is maintained as a fallback for offline/testing scenarios.

    Note: Parameters differ slightly from Rust implementation for legacy compatibility:
        - Python: alpha=0.6, beta=0.3, gamma=0.1
        - Rust:   alpha=0.4, beta=0.1, gamma=0.3
    """

    def __init__(
        self,
        season_length: int = 24,  # Default: Daily seasonality (24 hours)
        alpha: float = 0.6,  # Level smoothing (Higher = more responsive)
        beta: float = 0.3,  # Trend smoothing
        gamma: float = 0.1,  # Seasonality smoothing
    ) -> None:
        warnings.warn(
            "AdaptiveForecaster is deprecated in production. "
            "Use Rust Engine /api/v1/predictions for better performance.",
            DeprecationWarning,
            stacklevel=2,
        )
        self.season_length = season_length
        self.alpha = alpha
        self.beta = beta
        self.gamma = gamma

    def initial_trend(self, series: list[float]) -> float:
        """Estimate initial trend based on first season."""
        sum_trend = 0.0
        for i in range(self.season_length):
            sum_trend += (
                series[i + self.season_length] - series[i]
            ) / self.season_length
        return sum_trend / self.season_length

    def initial_seasonal_components(self, series: list[float]) -> list[float]:
        """Estimate initial seasonal indices."""
        seasonals = {}
        season_averages = []
        n_seasons = len(series) // self.season_length

        # Season averages
        for j in range(n_seasons):
            season_avg = (
                sum(
                    series[
                        self.season_length * j : self.season_length * j
                        + self.season_length
                    ],
                )
                / self.season_length
            )
            season_averages.append(season_avg)

        # Initial seasonal indices
        for i in range(self.season_length):
            sum_of_vals_over_avg = 0.0
            for j in range(n_seasons):
                sum_of_vals_over_avg += (
                    series[self.season_length * j + i] - season_averages[j]
                )
            seasonals[i] = sum_of_vals_over_avg / n_seasons

        return [seasonals[i] for i in range(self.season_length)]

    def predict(
        self,
        series: list[float],
        n_preds: int = 1,
    ) -> tuple[list[float], list[float]]:
        """
        Train on series and predict n_preds future steps.

        Returns:
            (predictions, lower_bound, upper_bound)
            Note: Simplified confidence interval based on standard deviation of residuals.
        """
        # Feature: If data is too short for Holt-Winters, fallback to simple Exponential Smoothing
        if len(series) < (self.season_length * 2):
            return self._simple_predict(series, n_preds)

        # Holt-Winters Initialization
        seasonals = self.initial_seasonal_components(series)
        season = {
            i: seasonals[i] for i in range(len(seasonals))
        }  # Dict for easier indexing

        # Initial Level/Trend
        level = series[0]
        trend = self.initial_trend(series)

        # Training (Walk-forward)
        residuals = []
        for i in range(len(series)):
            val = series[i]
            last_level = level
            last_trend = trend

            # Update components
            season_idx = i % self.season_length

            # Level
            level = self.alpha * (val - season[season_idx]) + (1 - self.alpha) * (
                last_level + last_trend
            )
            # Trend
            trend = self.beta * (level - last_level) + (1 - self.beta) * last_trend
            # Season
            season[season_idx] = (
                self.gamma * (val - level) + (1 - self.gamma) * season[season_idx]
            )

            # Calculate residual for confidence interval
            fitted = last_level + last_trend + season[season_idx]
            residuals.append(val - fitted)

        # Calculate residual std dev for confidence intervals (approx 95%)
        # Filter outliers from residuals to avoid exploding CI
        clean_residuals = [r for r in residuals if abs(r) < (max(series) * 0.5)]
        if not clean_residuals:
            clean_residuals = residuals

        mean_res = sum(clean_residuals) / len(clean_residuals)
        std_dev = math.sqrt(
            sum((r - mean_res) ** 2 for r in clean_residuals) / len(clean_residuals),
        )
        margin = 1.96 * std_dev  # 95% Confidence

        # Forecasting
        preds = []
        uppers = []
        lowers = []

        for k in range(1, n_preds + 1):
            season_idx = (len(series) + k - 1) % self.season_length
            forecast = level + (k * trend) + season[season_idx]

            # Ensure non-negative for network metrics
            forecast = max(0.0, forecast)

            preds.append(forecast)
            uppers.append(
                forecast + margin + (k * margin * 0.1),
            )  # Widen confidence over time
            lowers.append(max(0.0, forecast - margin - (k * margin * 0.1)))

        return preds, lowers, uppers

    def _simple_predict(
        self,
        series: list[float],
        n_preds: int,
    ) -> tuple[list[float], list[float], list[float]]:
        """Fallback: Simple Exponential Smoothing."""
        if not series:
            return ([0.0] * n_preds, [0.0] * n_preds, [0.0] * n_preds)

        alpha = 0.8
        level = series[0]

        residuals = []
        for val in series:
            prev = level
            level = alpha * val + (1 - alpha) * level
            residuals.append(val - prev)

        std_dev = 1.0
        if len(residuals) > 1:
            mean_res = sum(residuals) / len(residuals)
            std_dev = math.sqrt(
                sum((r - mean_res) ** 2 for r in residuals) / len(residuals),
            )

        margin = 2.5 * std_dev

        preds = [level] * n_preds
        lowers = [max(0.0, level - margin)] * n_preds
        uppers = [level + margin] * n_preds

        return preds, lowers, uppers


# Singleton
forecaster = AdaptiveForecaster()
