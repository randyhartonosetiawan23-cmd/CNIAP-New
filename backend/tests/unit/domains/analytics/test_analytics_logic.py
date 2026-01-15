from datetime import UTC, datetime

import pytest

# If polars is available in dev env
try:
    import polars as pl
except ImportError:
    pl = None


@pytest.mark.skipif(pl is None, reason="Polars not installed")
def test_traffic_aggregation_logic():
    """
    Test aggregating raw accounting logs into daily stats using Polars.
    Similar to TrafficAggregationService._aggregate_dataframe.
    """
    # Create dummy dataframe mimicking RadAcct
    data = pl.DataFrame(
        {
            "username": ["user1", "user1", "user2"],
            "acctinputoctets": [1000, 2000, 500],
            "acctoutputoctets": [100, 200, 50],
            "acctstarttime": [datetime.now(UTC), datetime.now(UTC), datetime.now(UTC)],
        }
    )

    # Aggregation Logic
    agg = data.group_by("username").agg(
        [
            pl.sum("acctinputoctets").alias("total_upload"),
            pl.sum("acctoutputoctets").alias("total_download"),
            pl.count("username").alias("session_count"),
        ]
    )

    # Verification
    user1_stats = agg.filter(pl.col("username") == "user1").head(1)
    assert user1_stats["total_upload"][0] == 3000
    assert user1_stats["total_download"][0] == 300
    assert user1_stats["session_count"][0] == 2

    user2_stats = agg.filter(pl.col("username") == "user2").head(1)
    assert user2_stats["total_upload"][0] == 500
