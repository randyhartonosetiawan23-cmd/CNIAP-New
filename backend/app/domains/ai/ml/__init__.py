"""
AI/ML Deep Learning Module
===========================
LSTM/GRU neural network models for network intelligence.

Tier Architecture:
    Tier 1: Statistical (EWMA, Holt-Winters) - Rust Engine [EXISTING]
    Tier 2: Classical ML (IsolationForest, LOF) - scikit-learn [UPGRADED]
    Tier 3: Deep Learning (LSTM/GRU) - PyTorch CPU [NEW]

Training Schedule:
    - Nightly 00:00-04:00 UTC (configurable via ML_TRAINING_CRON)
    - Resource-guarded (RAM/CPU checks before starting)
    - Model versioned and registered in analytics_model_registry
"""
