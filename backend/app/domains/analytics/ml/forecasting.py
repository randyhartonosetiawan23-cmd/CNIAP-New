"""Traffic Forecasting Service.

[ML] Uses ARIMA/SARIMAX for time-series forecasting.
[FALLBACK] Falls back to PolynomialRegression if statsmodels unavailable.
[PERF] Lazy loading: numpy/polars/sklearn loaded on first use.
[MIGRATION] Uses Polars for high-performance data processing.
"""

from dataclasses import dataclass
from datetime import timedelta
from typing import TYPE_CHECKING, Any

from structlog import get_logger

if TYPE_CHECKING:
    import polars as pl

logger = get_logger("ml.forecasting")


@dataclass
class ForecastResult:
    date: str
    predicted_usage_gb: float


class ForecastingService:
    """ML Service for Bandwidth Forecasting.

    [UPGRADE] Uses ARIMA for proper time-series modeling.
    [PERF] Libraries loaded lazily on first forecast request.
    """

    def __init__(self) -> None:
        self.use_arima = False
        self.arima_model: Any = None
        self._libs_loaded = False

    def _ensure_libs_loaded(self) -> None:
        """[PERF] Lazy load heavy ML libraries on first use."""
        if self._libs_loaded:
            return

        try:
            # Load libraries to check availability
            import statsmodels.tsa.arima.model  # noqa: F401

            self.use_arima = True
            logger.info("ARIMA forecasting enabled (statsmodels available)")
        except ImportError:
            logger.warning("statsmodels not found. Using polynomial fallback.")

        self._libs_loaded = True

    def train_and_predict(
        self,
        historical_data: list[dict],
        days_ahead: int = 7,
    ) -> list[ForecastResult]:
        """Train model on historical data and predict future usage.

        :param historical_data: List of dicts with 'date' (datetime) and 'usage_bytes' (int)
        :param days_ahead: Number of days to predict
        """
        import polars as pl

        self._ensure_libs_loaded()

        if len(historical_data) < 7:
            logger.warning(
                "Insufficient data for forecasting",
                count=len(historical_data),
            )
            return []

        # [POLARS] Create DataFrame and sort
        df = pl.DataFrame(historical_data).sort("date")
        df = df.with_columns((pl.col("usage_bytes") / (1024**3)).alias("usage_gb"))

        if self.use_arima:
            return self._arima_forecast(df, days_ahead)
        return self._polynomial_fallback(df, days_ahead)

    def _arima_forecast(
        self,
        df: pl.DataFrame,
        days_ahead: int,
    ) -> list[ForecastResult]:
        """[ML] ARIMA-based forecasting for time-series data."""
        import polars as pl
        from statsmodels.tsa.arima.model import ARIMA

        try:
            # [POLARS] Filter nulls+zeros FIRST, then extract numpy — avoids ShapeError
            clean = df.lazy().filter(
                pl.col("usage_gb").is_not_null() & (pl.col("usage_gb") > 0)
            ).collect()
            y = clean["usage_gb"].to_list()

            if len(y) < 7:
                logger.warning("ARIMA: insufficient non-null data points", count=len(y))
                return self._polynomial_fallback(df, days_ahead)

            import numpy as np
            y = np.array(y, dtype=np.float64)

            model = ARIMA(y, order=(1, 1, 1))
            fitted = model.fit()

            forecast = fitted.forecast(steps=days_ahead)

            # [POLARS] Get last date
            last_date = df["date"].max()
            future_dates = [
                last_date + timedelta(days=i) for i in range(1, days_ahead + 1)
            ]

            results = []
            for date, pred in zip(future_dates, forecast, strict=False):
                val = max(0.0, round(float(pred), 2))
                results.append(
                    ForecastResult(
                        date=date.strftime("%Y-%m-%d"),
                        predicted_usage_gb=val,
                    ),
                )

            logger.info(
                "ARIMA forecast completed",
                days_ahead=days_ahead,
                aic=round(fitted.aic, 2),
            )
            return results

        except Exception as e:
            logger.exception("ARIMA forecasting failed, using fallback", error=str(e))
            return self._polynomial_fallback(df, days_ahead)

    def _polynomial_fallback(
        self,
        df: pl.DataFrame,
        days_ahead: int,
    ) -> list[ForecastResult]:
        """[FALLBACK] Polynomial regression for environments without statsmodels."""
        import numpy as np
        import polars as pl

        try:
            from sklearn.linear_model import LinearRegression
            from sklearn.pipeline import make_pipeline
            from sklearn.preprocessing import PolynomialFeatures
        except ImportError:
            logger.exception("scikit-learn not available for fallback")
            return []

        # [POLARS] Add ordinal date column
        df = df.with_columns(
            pl.col("date")
            .map_elements(lambda d: d.toordinal(), return_dtype=pl.Int64)
            .alias("date_ordinal"),
        )

        X = df["date_ordinal"].to_numpy().reshape(-1, 1)
        y = df["usage_gb"].to_numpy()

        try:
            model = make_pipeline(PolynomialFeatures(degree=2), LinearRegression())
            model.fit(X, y)
            r_sq = model.score(X, y)
            logger.info("Polynomial fallback trained", r_squared=round(r_sq, 4))
        except Exception as e:
            logger.exception("Model training failed", error=str(e))
            return []

        # Predict Future
        last_date = df["date"].max()
        future_dates = [last_date + timedelta(days=i) for i in range(1, days_ahead + 1)]
        future_X = np.array([d.toordinal() for d in future_dates]).reshape(-1, 1)

        try:
            predictions = model.predict(future_X)
        except Exception as e:
            logger.exception("Prediction failed", error=str(e))
            return []

        results = []
        for date, pred in zip(future_dates, predictions, strict=False):
            val = max(0.0, round(float(pred), 2))
            results.append(
                ForecastResult(date=date.strftime("%Y-%m-%d"), predicted_usage_gb=val),
            )

        return results


forecasting_service = ForecastingService()
