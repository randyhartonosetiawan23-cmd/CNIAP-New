from pathlib import Path

import numpy as np
import pytest

try:
    import torch

    _TORCH_AVAILABLE = True
except ImportError:
    torch = None  # type: ignore[assignment]
    _TORCH_AVAILABLE = False

from app.domains.ai.ml.inference_service import MLInferenceService
from app.domains.ai.ml.networks import (
    AnomalyAutoencoder,
    TrafficLSTM,
    is_onnx_available,
    is_torch_available,
)


@pytest.mark.skipif(
    not is_torch_available() or not is_onnx_available(),
    reason="Torch or ONNX not available",
)
def test_onnx_export_and_inference_consistency(tmp_path):
    """
    Test that models can be exported to ONNX and produce consistent results with PyTorch.
    """
    # 0. Setup local persistence for test to avoid /app permission issues
    test_model_dir = tmp_path / "models"
    test_model_dir.mkdir()
    from app.domains.ai.ml.persistence import ModelPersistenceManager

    local_persistence = ModelPersistenceManager(model_dir=str(test_model_dir))

    # 1. Setup Models
    n_features = 6
    seq_len = 14
    horizon = 7
    version = "test_v1"

    lstm_model = TrafficLSTM(
        n_features=n_features,
        hidden_size=16,
        num_layers=1,
        forecast_horizon=horizon,
    )
    ae_model = AnomalyAutoencoder(n_features=n_features, hidden_size=16, num_layers=1)

    lstm_model.eval()
    ae_model.eval()

    # 2. Export to ONNX
    dummy_input = torch.randn(1, seq_len, n_features)

    lstm_onnx_path = local_persistence.save_onnx_model(
        lstm_model,
        "test_traffic_lstm",
        version,
        dummy_input=dummy_input,
        subdirectory="forecast",
    )
    ae_onnx_path = local_persistence.save_onnx_model(
        ae_model,
        "test_anomaly_autoencoder",
        version,
        dummy_input=dummy_input,
        subdirectory="anomaly",
    )

    assert Path(lstm_onnx_path).exists()
    assert Path(ae_onnx_path).exists()

    # 3. Load ONNX Sessions
    lstm_session = local_persistence.load_onnx_session(
        "test_traffic_lstm",
        version,
        subdirectory="forecast",
    )
    ae_session = local_persistence.load_onnx_session(
        "test_anomaly_autoencoder",
        version,
        subdirectory="anomaly",
    )

    assert lstm_session is not None
    assert ae_session is not None

    # 4. Compare Inference Results
    test_input_np = np.random.randn(1, seq_len, n_features).astype(np.float32)
    test_input_torch = torch.from_numpy(test_input_np)

    # LSTM Comparison
    with torch.no_grad():
        torch_output = lstm_model(test_input_torch).numpy()

    onnx_inputs = {lstm_session.get_inputs()[0].name: test_input_np}
    onnx_output = lstm_session.run(None, onnx_inputs)[0]

    # Expect results to be very close (float precision)
    np.testing.assert_allclose(torch_output, onnx_output, rtol=1e-5, atol=1e-5)

    # Autoencoder Comparison
    with torch.no_grad():
        torch_ae_output = ae_model(test_input_torch).numpy()

    onnx_ae_inputs = {ae_session.get_inputs()[0].name: test_input_np}
    onnx_ae_output = ae_session.run(None, onnx_ae_inputs)[0]

    np.testing.assert_allclose(torch_ae_output, onnx_ae_output, rtol=1e-5, atol=1e-5)

    # Cleanup
    Path(lstm_onnx_path).unlink()
    Path(ae_onnx_path).unlink()


@pytest.mark.skipif(not _TORCH_AVAILABLE, reason="PyTorch not installed")
def test_inference_service_fallback():
    """
    Test that MLInferenceService correctly falls back to PyTorch if ONNX is missing.
    """
    inference_service = MLInferenceService()

    # Manually inject a PyTorch model but no ONNX session
    n_features = 6
    lstm_model = TrafficLSTM(
        n_features=n_features,
        hidden_size=16,
        num_layers=1,
        forecast_horizon=7,
    )
    inference_service._traffic_lstm = lstm_model
    inference_service._lstm_session = None  # Ensure no ONNX

    test_data = np.random.randn(14, n_features).astype(np.float32)

    # This should trigger PyTorch fallback
    result = inference_service.forecast_traffic(test_data)

    assert result is not None
    assert "predictions" in result
    assert result["model_version"] is None  # we didn't set it
