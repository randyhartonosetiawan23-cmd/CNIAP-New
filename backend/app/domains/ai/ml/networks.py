"""
LSTM/GRU Neural Networks for Network Traffic Prediction.

[TIER 3] Deep Learning models optimized for CPU-only environments.

Architecture:
    Input (sequence_length, n_features)
        → LSTM/GRU layers (hidden_size, num_layers, dropout)
        → Fully Connected layer
        → Output (forecast_horizon)

Models:
    - TrafficLSTM: Multi-variate traffic volume prediction
    - AnomalyLSTM: Autoencoder-style anomaly detection via reconstruction error

Optimizations for 4-vCPU / 7.5 GB RAM:
    - torch.set_num_threads(2) during training to limit CPU
    - Gradient accumulation for effective larger batches
    - Mixed-precision disabled (CPU: float32 only)
    - Lean architecture: hidden_size=64, layers=2

[SECURE SDLC] No external model loading - all models trained from scratch.
"""

from typing import Any

import numpy as np
from structlog import get_logger

logger = get_logger("ai.ml.networks")

# Deferred PyTorch import — graceful degradation if not installed
_torch_available = False
try:
    import torch
    from torch import nn

    _torch_available = True
    logger.info("ai.ml.pytorch.available", version=torch.__version__)
except ImportError:
    logger.warning(
        "ai.ml.pytorch.unavailable",
        msg="PyTorch not installed. Deep learning features disabled. "
        "Install with: pip install 'cniap-v2[deeplearning]'",
    )


def is_torch_available() -> bool:
    """Check if PyTorch is available."""
    return _torch_available


_onnx_available = False
try:
    import onnx
    import onnxruntime as ort

    _onnx_available = True
    logger.info(
        "ai.ml.onnx.available",
        ort_version=ort.__version__,
        onnx_version=onnx.__version__,
    )
except ImportError:
    logger.warning(
        "ai.ml.onnx.unavailable",
        msg="ONNX Runtime not installed. Fast inference mode disabled.",
    )


def is_onnx_available() -> bool:
    """Check if ONNX/ONNXRuntime is available."""
    return _onnx_available


# Public constant aliases — use these for simple checks at import time
# (avoids calling the predicate function on every request)
TORCH_AVAILABLE: bool = _torch_available
ONNX_AVAILABLE: bool = _onnx_available


# ==============================================================================
# TRAFFIC FORECASTING LSTM
# ==============================================================================


class TrafficLSTM(nn.Module if _torch_available else object):
    """
    [TIER 3] LSTM for multi-variate traffic volume forecasting.

    Architecture:
        Input: (batch, seq_len, n_features)  e.g., (32, 30, 6)
        → LSTM(input_size=n_features, hidden_size=64, num_layers=2, dropout=0.2)
        → LayerNorm(hidden_size)
        → Linear(hidden_size, forecast_horizon)
        Output: (batch, forecast_horizon)  e.g., (32, 7)

    Features used:
        - bytes_in, bytes_out (traffic volume)
        - session_count (active RADIUS sessions)
        - unique_users (distinct usernames)
        - day_of_week (cyclical encoding: sin, cos)
        - is_holiday (binary from academic calendar)
    """

    def __init__(
        self,
        n_features: int = 6,
        hidden_size: int = 64,
        num_layers: int = 2,
        dropout: float = 0.2,
        forecast_horizon: int = 7,
    ) -> None:
        if not _torch_available:
            msg = "PyTorch not installed. Install with: pip install torch"
            raise RuntimeError(msg)
        super().__init__()

        self.hidden_size = hidden_size
        self.num_layers = num_layers
        self.forecast_horizon = forecast_horizon

        # LSTM encoder
        self.lstm = nn.LSTM(
            input_size=n_features,
            hidden_size=hidden_size,
            num_layers=num_layers,
            dropout=dropout if num_layers > 1 else 0.0,
            batch_first=True,
        )

        # Normalization for training stability
        self.layer_norm = nn.LayerNorm(hidden_size)

        # Forecast head
        self.fc = nn.Sequential(
            nn.Linear(hidden_size, hidden_size // 2),
            nn.ReLU(),
            nn.Dropout(dropout),
            nn.Linear(hidden_size // 2, forecast_horizon),
        )

    def forward(self, x: torch.Tensor) -> torch.Tensor:
        """Forward pass: sequence → forecast.

        Args:
            x: Input tensor (batch, seq_len, n_features)

        Returns:
            Predictions tensor (batch, forecast_horizon)
        """
        # LSTM encoding
        lstm_out, _ = self.lstm(x)

        # Take last timestep output
        last_hidden = lstm_out[:, -1, :]

        # Normalize + forecast
        normalized = self.layer_norm(last_hidden)
        return self.fc(normalized)


# ==============================================================================
# ANOMALY DETECTION AUTOENCODER (LSTM-based)
# ==============================================================================


class AnomalyAutoencoder(nn.Module if _torch_available else object):
    """
    [TIER 3] LSTM Autoencoder for anomaly detection.

    Principle: Train to reconstruct normal traffic patterns.
    High reconstruction error → anomaly.

    Architecture:
        Encoder: LSTM → compressed hidden state
        Decoder: LSTM → reconstruct input sequence
        Loss: MSE between input and reconstruction

    Anomaly Score:
        reconstruction_error = MSE(input, output)
        is_anomaly = reconstruction_error > threshold (learned from training)
    """

    def __init__(
        self,
        n_features: int = 6,
        hidden_size: int = 32,
        num_layers: int = 1,
        dropout: float = 0.1,
    ) -> None:
        if not _torch_available:
            msg = "PyTorch not installed"
            raise RuntimeError(msg)
        super().__init__()

        self.n_features = n_features
        self.hidden_size = hidden_size

        # Encoder
        self.encoder = nn.LSTM(
            input_size=n_features,
            hidden_size=hidden_size,
            num_layers=num_layers,
            batch_first=True,
            dropout=dropout if num_layers > 1 else 0.0,
        )

        # Decoder
        self.decoder = nn.LSTM(
            input_size=hidden_size,
            hidden_size=hidden_size,
            num_layers=num_layers,
            batch_first=True,
            dropout=dropout if num_layers > 1 else 0.0,
        )

        # Output projection back to feature space
        self.output_layer = nn.Linear(hidden_size, n_features)

    def forward(self, x: torch.Tensor) -> torch.Tensor:
        """Forward pass: encode → decode → reconstruct.

        Args:
            x: Input (batch, seq_len, n_features)

        Returns:
            Reconstruction (batch, seq_len, n_features)
        """
        _batch_size, seq_len, _ = x.shape

        # Encode
        _, (hidden, cell) = self.encoder(x)

        # Decode: repeat encoded state for each timestep
        decoder_input = hidden[-1].unsqueeze(1).repeat(1, seq_len, 1)
        decoder_out, _ = self.decoder(decoder_input, (hidden, cell))

        # Project back to feature space
        return self.output_layer(decoder_out)

    def anomaly_score(self, x: torch.Tensor) -> torch.Tensor:
        """Compute per-sample reconstruction error (anomaly score).

        Args:
            x: Input (batch, seq_len, n_features)

        Returns:
            Anomaly scores (batch,) — higher = more anomalous
        """
        with torch.no_grad():
            reconstruction = self.forward(x)
            # MSE per sample (mean over seq_len and features)
            return torch.mean((x - reconstruction) ** 2, dim=(1, 2))


# ==============================================================================
# DATA PREPROCESSING UTILITIES
# ==============================================================================


class TimeSeriesDataset:
    """
    Sliding-window dataset for time-series training.

    Converts flat feature arrays into (input_seq, target) pairs.
    Compatible with both LSTM forecast and autoencoder training.
    """

    def __init__(
        self,
        data: np.ndarray,
        sequence_length: int = 30,
        forecast_horizon: int = 7,
        mode: str = "forecast",
    ) -> None:
        """
        Args:
            data: Shape (n_samples, n_features) — must be chronologically ordered
            sequence_length: Number of past timesteps for input
            forecast_horizon: Number of future timesteps to predict
            mode: "forecast" or "autoencoder"
        """
        self.data = data.astype(np.float32)
        self.sequence_length = sequence_length
        self.forecast_horizon = forecast_horizon
        self.mode = mode

        if mode == "forecast":
            # Need enough data for input + horizon
            self.n_samples = len(data) - sequence_length - forecast_horizon + 1
        else:
            # Autoencoder: input = output
            self.n_samples = len(data) - sequence_length + 1

        if self.n_samples <= 0:
            logger.warning(
                "ai.ml.dataset.insufficient_data",
                data_len=len(data),
                required=sequence_length
                + (forecast_horizon if mode == "forecast" else 0),
            )
            self.n_samples = 0

    def __len__(self) -> int:
        return max(0, self.n_samples)

    def get_batch(
        self,
        indices: list[int],
    ) -> tuple[np.ndarray, np.ndarray]:
        """Get a batch of (input, target) pairs.

        Returns:
            input_seqs: (batch, seq_len, n_features)
            targets: forecast=(batch, horizon) or autoencoder=(batch, seq_len, n_features)
        """
        input_seqs = []
        targets = []

        for idx in indices:
            x = self.data[idx : idx + self.sequence_length]
            input_seqs.append(x)

            if self.mode == "forecast":
                # Target: next `forecast_horizon` days of a specific feature (e.g., bytes_total)
                start = idx + self.sequence_length
                t = self.data[
                    start : start + self.forecast_horizon,
                    0,
                ]  # Feature 0 = primary metric
                targets.append(t)
            else:
                # Autoencoder: target is the input itself
                targets.append(x)

        return np.array(input_seqs), np.array(targets)

    def iter_batches(
        self,
        batch_size: int = 32,
        shuffle: bool = True,
    ) -> Any:
        """Iterate over dataset in batches.

        Yields:
            (input_batch, target_batch) numpy arrays
        """
        indices = list(range(self.n_samples))
        if shuffle:
            np.random.shuffle(indices)

        for start in range(0, len(indices), batch_size):
            batch_indices = indices[start : start + batch_size]
            yield self.get_batch(batch_indices)


class FeatureScaler:
    """
    MinMax scaler for time-series features.

    Stores per-feature min/max for reproducible inference.
    Serializable as dict for model registry metadata.
    """

    def __init__(self) -> None:
        self.min_vals: np.ndarray | None = None
        self.max_vals: np.ndarray | None = None
        self.is_fitted = False

    def fit(self, data: np.ndarray) -> FeatureScaler:
        """Compute min/max from training data."""
        self.min_vals = data.min(axis=0)
        self.max_vals = data.max(axis=0)
        # Avoid division by zero for constant features
        self.max_vals = np.where(
            self.max_vals == self.min_vals,
            self.min_vals + 1.0,
            self.max_vals,
        )
        self.is_fitted = True
        return self

    def transform(self, data: np.ndarray) -> np.ndarray:
        """Scale to [0, 1] range."""
        if not self.is_fitted:
            msg = "Scaler not fitted. Call fit() first."
            raise RuntimeError(msg)
        return (data - self.min_vals) / (self.max_vals - self.min_vals)

    def inverse_transform(self, data: np.ndarray) -> np.ndarray:
        """Inverse scale from [0, 1] back to original range."""
        if not self.is_fitted:
            msg = "Scaler not fitted. Call fit() first."
            raise RuntimeError(msg)
        return data * (self.max_vals - self.min_vals) + self.min_vals

    def to_dict(self) -> dict[str, Any]:
        """Serialize for storage in model registry JSONB."""
        return {
            "min_vals": self.min_vals.tolist() if self.min_vals is not None else None,
            "max_vals": self.max_vals.tolist() if self.max_vals is not None else None,
            "is_fitted": self.is_fitted,
        }

    @classmethod
    def from_dict(cls, data: dict[str, Any]) -> FeatureScaler:
        """Deserialize from model registry JSONB."""
        scaler = cls()
        if data.get("min_vals") is not None:
            scaler.min_vals = np.array(data["min_vals"])
            scaler.max_vals = np.array(data["max_vals"])
            scaler.is_fitted = data.get("is_fitted", True)
        return scaler
