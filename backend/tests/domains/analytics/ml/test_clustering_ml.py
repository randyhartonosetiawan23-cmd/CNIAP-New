"""
ML Clustering (User Segmentation) Tests.

Comprehensive tests for ClusteringService with KMeans.
"""

from __future__ import annotations

from app.domains.analytics.ml.clustering import (
    ClusteringService,
    UserSegment,
    clustering_service,
)


class TestUserSegment:
    """Tests for UserSegment dataclass."""

    def test_user_segment_creation(self) -> None:
        """Test UserSegment dataclass instantiation."""
        segment = UserSegment(
            username="john_doe",
            cluster_id=1,
            cluster_label="Power User",
        )
        assert segment.username == "john_doe"
        assert segment.cluster_id == 1
        assert segment.cluster_label == "Power User"

    def test_user_segment_casual(self) -> None:
        """Test casual user segment."""
        segment = UserSegment(
            username="casual_user",
            cluster_id=0,
            cluster_label="Casual User",
        )
        assert segment.cluster_label == "Casual User"


class TestClusteringService:
    """Tests for ClusteringService ML clustering."""

    def test_service_initialization(self) -> None:
        """Test ClusteringService initializes correctly."""
        service = ClusteringService()
        assert service.model is not None
        assert service.scaler is not None
        assert service.model.n_clusters == 3

    def test_segment_users_insufficient_data(self) -> None:
        """Test that insufficient data returns empty list."""
        service = ClusteringService()
        # Less than 5 samples
        data = [
            {
                "username": f"user{i}",
                "download_mb": 100,
                "upload_mb": 10,
                "duration_h": 2,
            }
            for i in range(3)
        ]
        results = service.segment_users(data)
        assert results == []

    def test_segment_users_normal_usage(self) -> None:
        """Test segmentation with varied usage patterns."""
        service = ClusteringService()
        data = [
            # Casual users (low usage)
            {
                "username": "casual1",
                "download_mb": 50,
                "upload_mb": 5,
                "duration_h": 0.5,
            },
            {
                "username": "casual2",
                "download_mb": 75,
                "upload_mb": 10,
                "duration_h": 1,
            },
            {
                "username": "casual3",
                "download_mb": 60,
                "upload_mb": 8,
                "duration_h": 0.8,
            },
            # Standard users (medium usage)
            {
                "username": "standard1",
                "download_mb": 500,
                "upload_mb": 50,
                "duration_h": 3,
            },
            {
                "username": "standard2",
                "download_mb": 600,
                "upload_mb": 60,
                "duration_h": 4,
            },
            {
                "username": "standard3",
                "download_mb": 550,
                "upload_mb": 55,
                "duration_h": 3.5,
            },
            # Power users (high usage)
            {
                "username": "power1",
                "download_mb": 5000,
                "upload_mb": 500,
                "duration_h": 10,
            },
            {
                "username": "power2",
                "download_mb": 6000,
                "upload_mb": 600,
                "duration_h": 12,
            },
            {
                "username": "power3",
                "download_mb": 5500,
                "upload_mb": 550,
                "duration_h": 11,
            },
        ]

        results = service.segment_users(data)

        assert len(results) == 9
        assert all(isinstance(r, UserSegment) for r in results)

        # Check that all 3 clusters are represented
        cluster_ids = {r.cluster_id for r in results}
        assert len(cluster_ids) == 3

        # Check valid labels
        valid_labels = {"Casual User", "Standard User", "Power User"}
        for r in results:
            assert r.cluster_label in valid_labels

    def test_segment_users_label_assignment(self) -> None:
        """Test that labels are assigned based on download_mb."""
        service = ClusteringService()
        data = [
            # Very distinct groups for predictable clustering
            {"username": "low1", "download_mb": 10, "upload_mb": 1, "duration_h": 0.1},
            {"username": "low2", "download_mb": 15, "upload_mb": 2, "duration_h": 0.2},
            {"username": "low3", "download_mb": 12, "upload_mb": 1, "duration_h": 0.1},
            {"username": "mid1", "download_mb": 500, "upload_mb": 50, "duration_h": 5},
            {"username": "mid2", "download_mb": 550, "upload_mb": 55, "duration_h": 6},
            {
                "username": "mid3",
                "download_mb": 520,
                "upload_mb": 52,
                "duration_h": 5.5,
            },
            {
                "username": "high1",
                "download_mb": 10000,
                "upload_mb": 1000,
                "duration_h": 20,
            },
            {
                "username": "high2",
                "download_mb": 12000,
                "upload_mb": 1200,
                "duration_h": 24,
            },
            {
                "username": "high3",
                "download_mb": 11000,
                "upload_mb": 1100,
                "duration_h": 22,
            },
        ]

        results = service.segment_users(data)

        # Find segments for known users
        low_segment = next(r for r in results if r.username == "low1")
        high_segment = next(r for r in results if r.username == "high1")

        # Low users should be "Casual", high users should be "Power"
        assert low_segment.cluster_label == "Casual User"
        assert high_segment.cluster_label == "Power User"

    def test_segment_users_exactly_5_samples(self) -> None:
        """Test with exactly 5 samples (minimum threshold)."""
        service = ClusteringService()
        data = [
            {
                "username": f"user{i}",
                "download_mb": 100 * (i + 1),
                "upload_mb": 10 * (i + 1),
                "duration_h": i + 1,
            }
            for i in range(5)
        ]

        results = service.segment_users(data)
        assert len(results) == 5

    def test_segment_users_all_same_usage(self) -> None:
        """Test with identical usage data."""
        import warnings

        service = ClusteringService()
        data = [
            {
                "username": f"user{i}",
                "download_mb": 500,
                "upload_mb": 50,
                "duration_h": 5,
            }
            for i in range(9)
        ]

        # KMeans may issue convergence warning with identical data
        with warnings.catch_warnings():
            warnings.simplefilter("ignore")
            results = service.segment_users(data)

        # All users should be returned
        assert len(results) == 9


class TestClusteringServiceEdgeCases:
    """Edge case tests for ClusteringService."""

    def test_empty_data(self) -> None:
        """Test with empty data list."""
        service = ClusteringService()
        results = service.segment_users([])
        assert results == []

    def test_singleton_instance(self) -> None:
        """Test that clustering_service is a singleton."""
        assert clustering_service is not None
        assert isinstance(clustering_service, ClusteringService)

    def test_negative_values(self) -> None:
        """Test behavior with edge case values."""
        service = ClusteringService()
        data = [
            {"username": "user1", "download_mb": 0, "upload_mb": 0, "duration_h": 0},
            {"username": "user2", "download_mb": 0, "upload_mb": 0, "duration_h": 0},
            {"username": "user3", "download_mb": 100, "upload_mb": 10, "duration_h": 1},
            {"username": "user4", "download_mb": 100, "upload_mb": 10, "duration_h": 1},
            {
                "username": "user5",
                "download_mb": 1000,
                "upload_mb": 100,
                "duration_h": 10,
            },
        ]

        results = service.segment_users(data)
        assert len(results) == 5
