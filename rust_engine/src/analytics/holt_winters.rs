//! # Holt-Winters Triple Exponential Smoothing
//!
//! [SECURE SDLC] Consolidated implementation for seasonal traffic forecasting and anomaly detection.
//!
//! This provides a stateful model that tracks:
//! - **Level (Lt)**: The baseline value (smoothed average)
//! - **Trend (Bt)**: The rate of change (growth/decline)
//! - **Seasonality (St)**: The repetitive pattern (e.g., hourly campus usage)

use serde::{Deserialize, Serialize};
use std::time::Instant;

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PredictionResult {
    pub step: usize,
    pub value: f64,
    pub confidence: f64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct HoltWinters {
    pub level: f64,
    pub trend: f64,
    pub seasonal: Vec<f64>,
    pub alpha: f64,
    pub beta: f64,
    pub gamma: f64,
    pub period: usize,
    pub sample_count: u64,
    /// Last time this model was updated; used for TTL/LRU pruning (Req 6)
    #[serde(skip, default = "Instant::now")]
    pub last_updated: Instant,
}

impl HoltWinters {
    /// Create new model with default optimized parameters for network traffic
    pub fn new(period: usize) -> Self {
        Self {
            level: 0.0,
            trend: 0.0,
            seasonal: vec![1.0; period],
            alpha: 0.4, // Level smoothing
            beta: 0.1,  // Trend smoothing
            gamma: 0.3, // Seasonality smoothing
            period,
            sample_count: 0,
            last_updated: Instant::now(),
        }
    }

    /// Update with a single new observation (Real-time mode)
    pub fn update(&mut self, value: f64, hour: usize) {
        let h = hour % self.period;

        // Initialization phase
        if self.sample_count < self.period as u64 {
            self.level =
                (self.level * self.sample_count as f64 + value) / (self.sample_count as f64 + 1.0);
            self.sample_count += 1;
            self.last_updated = Instant::now();
            return;
        }

        let prev_level = self.level;
        let prev_trend = self.trend;
        let prev_seasonal = self.seasonal[h];

        // Level update (deseasonalized)
        let seasonal_factor = prev_seasonal.max(0.01);
        self.level =
            self.alpha * (value / seasonal_factor) + (1.0 - self.alpha) * (prev_level + prev_trend);

        // Trend update
        self.trend = self.beta * (self.level - prev_level) + (1.0 - self.beta) * prev_trend;

        // Seasonal update
        self.seasonal[h] =
            self.gamma * (value / self.level.max(1.0)) + (1.0 - self.gamma) * prev_seasonal;

        self.sample_count += 1;
        self.last_updated = Instant::now();
    }

    /// Predict value at future step offset
    pub fn predict_step(&self, steps_ahead: usize, current_step: usize) -> f64 {
        let target_idx = (current_step + steps_ahead) % self.period;
        (self.level + self.trend * steps_ahead as f64) * self.seasonal[target_idx]
    }

    /// Generate batch predictions based on historical series (Batch mode)
    pub fn predict_batch(&self, series: &[f64], forecast_horizon: usize) -> Vec<PredictionResult> {
        let n = series.len();
        if n < self.period * 2 {
            return Vec::new();
        }

        // Clone to avoid mutating self during batch training
        let mut model = self.clone();

        // Train on series
        for (i, &val) in series.iter().enumerate() {
            model.update(val, i);
        }

        let mut predictions = Vec::with_capacity(forecast_horizon);
        for h in 1..=forecast_horizon {
            let forecast = model.predict_step(h, n);
            let confidence = 1.0 - (0.05 * h as f64).min(0.9);

            predictions.push(PredictionResult {
                step: h,
                value: forecast.max(0.0),
                confidence,
            });
        }

        predictions
    }
}
