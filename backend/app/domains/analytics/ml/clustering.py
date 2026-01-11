"""
User Segmentation Service.

[ML] Uses KMeans clustering to group users by usage patterns.
[MIGRATION] Uses Polars for high-performance data processing.
"""

from __future__ import annotations

from dataclasses import dataclass

import polars as pl
from sklearn.cluster import KMeans
from sklearn.preprocessing import StandardScaler
from structlog import get_logger

logger = get_logger("ml.clustering")


@dataclass
class UserSegment:
    username: str
    cluster_id: int
    cluster_label: str


class ClusteringService:
    """ML Service for User Segmentation."""

    def __init__(self) -> None:
        self.model = KMeans(n_clusters=3, random_state=42, n_init=10)
        self.scaler = StandardScaler()

    def segment_users(self, usage_data: list[dict]) -> list[UserSegment]:
        """
        Segment users based on usage metrics.

        :param usage_data: List of dicts with 'username', 'download_mb', 'upload_mb', 'duration_h'
        """
        if len(usage_data) < 5:
            logger.warning("Insufficient data for clustering", count=len(usage_data))
            return []

        # [POLARS] Create DataFrame
        df = pl.DataFrame(usage_data)
        features = ["download_mb", "upload_mb", "duration_h"]

        # [POLARS] Select features and convert to numpy
        X = df.select(features).to_numpy()
        X_scaled = self.scaler.fit_transform(X)

        # Cluster
        clusters = self.model.fit_predict(X_scaled)

        # [POLARS] Add clusters column
        df = df.with_columns(pl.Series(name="cluster", values=clusters))

        # [POLARS] Calculate cluster means for labeling
        cluster_means = (
            df.group_by("cluster")
            .agg(pl.col("download_mb").mean().alias("mean_download"))
            .sort("mean_download")
        )
        sorted_clusters = cluster_means["cluster"].to_list()

        # Handle cases where fewer than 3 clusters exist (e.g., identical data)
        labels = ["Casual User", "Standard User", "Power User"]
        label_map = {}
        for i, cluster_id in enumerate(sorted_clusters):
            label_map[cluster_id] = labels[min(i, len(labels) - 1)]

        # Format Results
        results = []
        for row in df.iter_rows(named=True):
            cluster_id = int(row["cluster"])
            results.append(
                UserSegment(
                    username=row["username"],
                    cluster_id=cluster_id,
                    cluster_label=label_map[cluster_id],
                )
            )

        # [POLARS] Value counts for logging
        counts = df["cluster"].value_counts().to_dicts()
        logger.info("Users segmented", details=counts)
        return results


clustering_service = ClusteringService()
