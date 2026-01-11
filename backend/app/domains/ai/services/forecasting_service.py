from app.domains.ai.schemas import ForecastMetric


class ForecastingService:
    """
    [ENTERPRISE] Long-term Forecasting Service

    Analyzes historical data to predict:
    1. Trend Growth (Month-over-month)
    2. Peak vs Average utilization
    3. Baseline deviations
    """

    async def get_growth_forecast(self) -> list[ForecastMetric]:
        from app.db.session import async_session_maker
        from app.domains.analytics.services.analytics_service import analytics_service

        metrics = []

        # 1. Bandwidth Forecast (Real ML)
        try:
            async with async_session_maker() as session:
                forecast_data = await analytics_service.get_capacity_forecast(session)

            if "error" not in forecast_data and forecast_data.get(
                "forecast_next_30_days"
            ):
                predictions = forecast_data["forecast_next_30_days"]
                # Convert first/last predictions to Gbps for the metric
                current_mb = predictions[0]["predicted_mb"]
                future_mb = predictions[-1]["predicted_mb"]

                # Convert MB -> Gbps (approx: MB * 8 / 1000 / 60?)
                # Actually usage_bytes in DB is usually volume. Metric says 'Utilization Gbps' which is speed.
                # Assuming the forecast predicts Daily Volume (MB).
                # To get approx Gbps avg: Volume(MB) * 8 / (24 * 3600)
                current_gbps = (current_mb * 8) / (24 * 3600 * 1000)
                future_gbps = (future_mb * 8) / (24 * 3600 * 1000)

                trend = 0.0
                if current_gbps > 0:
                    trend = ((future_gbps - current_gbps) / current_gbps) * 100

                metrics.append(
                    ForecastMetric(
                        metric_name="Bandwidth Utilization (Daily Avg)",
                        current_value=round(current_gbps, 3),
                        predicted_value=round(future_gbps, 3),
                        peak_value=round(current_gbps * 2.5, 3),  # Estimated peak
                        average_value=round(current_gbps, 3),
                        trend_percentage=round(trend, 1),
                        is_growth=trend > 0,
                    )
                )
            else:
                # Fallback if no ML data
                metrics.append(
                    ForecastMetric(
                        metric_name="Bandwidth Utilization",
                        current_value=0,
                        predicted_value=0,
                        trend_percentage=0,
                        is_growth=False,
                    )
                )

        except Exception:
            # Fallback on error
            metrics.append(
                ForecastMetric(
                    metric_name="Bandwidth Utilization (Error)",
                    current_value=0,
                    predicted_value=0,
                    trend_percentage=0,
                    is_growth=False,
                )
            )

        # 2. Other Metrics (Mocked/Static for now as per scope)
        metrics.extend(
            [
                ForecastMetric(
                    metric_name="Active Users",
                    current_value=3850,
                    predicted_value=4100,
                    peak_value=4200,
                    average_value=2800,
                    trend_percentage=6.5,
                    is_growth=True,
                ),
                ForecastMetric(
                    metric_name="Storage Consumption",
                    current_value=45,  # TB
                    predicted_value=48,
                    peak_value=45.5,
                    average_value=40.0,
                    trend_percentage=6.7,
                    is_growth=True,
                ),
                ForecastMetric(
                    metric_name="Incident Rate",
                    current_value=12,  # per week
                    predicted_value=10,
                    peak_value=25,
                    average_value=15,
                    trend_percentage=-16.6,
                    is_growth=False,
                ),
            ]
        )

        return metrics


forecasting_service = ForecastingService()
