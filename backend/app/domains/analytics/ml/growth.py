"""
Growth Prediction Service.

[ML] Predicts user base and traffic growth.
[MIGRATION] Uses Polars for high-performance data processing.
"""


from dataclasses import dataclass
from datetime import UTC, datetime

import numpy as np
import polars as pl
from sklearn.linear_model import LinearRegression
from structlog import get_logger

logger = get_logger("ml.growth")


@dataclass
class GrowthResult:
    month: str
    predicted_users: int
    predicted_traffic_gb: float
    growth_rate_users: float
    growth_rate_traffic: float


class GrowthService:
    """ML Service for Growth Prediction."""

    def __init__(self) -> None:
        self.model_users = LinearRegression()
        self.model_traffic = LinearRegression()

    def predict_growth(
        self,
        monthly_data: list[dict],
        months_ahead: int = 6,
    ) -> list[GrowthResult]:
        """
        Predict future growth based on monthly stats.

        :param monthly_data: List of dicts with 'month' (YYYY-MM-01), 'active_users', 'total_traffic_gb'
        """
        if len(monthly_data) < 3:
            logger.warning(
                "Insufficient data for growth prediction",
                count=len(monthly_data),
            )
            return []

        # [POLARS] Create DataFrame
        df = pl.DataFrame(monthly_data)

        # [POLARS] Parse and sort by month
        df = df.with_columns(pl.col("month").str.to_datetime("%Y-%m-%d").alias("month"))
        df = df.sort("month")

        # [POLARS] Create ordinal column for regression
        df = df.with_columns(
            pl.col("month")
            .map_elements(lambda d: d.toordinal(), return_dtype=pl.Int64)
            .alias("ordinal"),
        )

        X = df["ordinal"].to_numpy().reshape(-1, 1)
        y_users = df["active_users"].to_numpy()
        y_traffic = df["total_traffic_gb"].to_numpy()

        # Train Models
        self.model_users.fit(X, y_users)
        self.model_traffic.fit(X, y_traffic)

        # [POLARS] Get last month and generate future dates
        last_date = df["month"].max()

        # Generate future months using Python datetime
        future_dates = []
        current = last_date
        for i in range(1, months_ahead + 1):
            # Add months by calculating year/month
            year = current.year + ((current.month + i - 1) // 12)
            month = ((current.month + i - 1) % 12) + 1
            future_dates.append(datetime(year, month, 1, tzinfo=UTC))

        future_X = np.array([d.toordinal() for d in future_dates]).reshape(-1, 1)

        pred_users = self.model_users.predict(future_X)
        pred_traffic = self.model_traffic.predict(future_X)

        # Get last values for growth rate calculation
        last_users = float(y_users[-1])
        last_traffic = float(y_traffic[-1])

        results = []
        for i, date in enumerate(future_dates):
            p_users = int(max(0, round(pred_users[i])))
            p_traffic = float(max(0, round(pred_traffic[i], 2)))

            prev_users = last_users if i == 0 else results[-1].predicted_users
            prev_traffic = last_traffic if i == 0 else results[-1].predicted_traffic_gb

            rate_users = 0.0
            if prev_users > 0:
                rate_users = round(((p_users - prev_users) / prev_users) * 100, 2)

            rate_traffic = 0.0
            if prev_traffic > 0:
                rate_traffic = round(
                    ((p_traffic - prev_traffic) / prev_traffic) * 100,
                    2,
                )

            results.append(
                GrowthResult(
                    month=date.strftime("%Y-%m"),
                    predicted_users=p_users,
                    predicted_traffic_gb=p_traffic,
                    growth_rate_users=rate_users,
                    growth_rate_traffic=rate_traffic,
                ),
            )

        return results


growth_service = GrowthService()
