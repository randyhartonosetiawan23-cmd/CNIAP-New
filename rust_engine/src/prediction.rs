//! # Holt-Winters Prediction Model
//!
//! [SECURE SDLC] Triple Exponential Smoothing for seasonal traffic forecasting.
//! [OWASP A04:2021] Proactive capacity planning prevents service degradation.
//!
//! ## Architecture Role
//!
//! This module is the **PRIMARY** Holt-Winters implementation in CNIAP.
//! Python's `adaptive_forecast.py` is maintained as a fallback only.
//!
//! ## Algorithm Components
//!
//! - **Level (Lt)**: The baseline value (smoothed average)
//! - **Trend (Bt)**: The rate of change (growth/decline)
//! - **Seasonality (St)**: The repetitive pattern (e.g., hourly campus usage)
//!
//! ## Integration Flow
//!
//! ```text
//! NetFlow Collector ──→ Aggregator ──→ HoltWinters::predict()
//!                                            ↓
//!                                     /api/v1/predictions
//!                                            ↓
//!                           ┌────────────────┴────────────────┐
//!                           ↓                                 ↓
//!                     Python Backend                     Frontend
//!                  (forecasting_service)              (aiApi.ts)
//! ```
//!
//! ## Parameters
//!
//! - `alpha` (0.4): Level smoothing - higher = more responsive to recent changes
//! - `beta` (0.1): Trend smoothing - lower = slower trend adaptation
//! - `gamma` (0.3): Seasonality smoothing - moderate for daily patterns
//! - `period` (24): Hourly seasonality for 24-hour campus cycle

use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PredictionResult {
    pub step: usize,
    pub value: f64,
    pub confidence: f64,
}

pub struct HoltWinters {
    alpha: f64,    // Level smoothing factor (0 < alpha < 1)
    beta: f64,     // Trend smoothing factor (0 < beta < 1)
    gamma: f64,    // Seasonality smoothing factor (0 < gamma < 1)
    period: usize, // Seasonality period (e.g., 24 for hourly)
}

impl HoltWinters {
    /// Create new model with default optimized parameters for network traffic
    pub fn new(period: usize) -> Self {
        Self {
            alpha: 0.4, // Responsive to level changes
            beta: 0.1,  // Slow trend adaption
            gamma: 0.3, // Moderate seasonality update
            period,
        }
    }

    /// Generate predictions based on historical series
    /// `series`: Vector of f64 values representing the metric (e.g., bytes/hour) over time
    /// `forecast_horizon`: How many steps ahead to predict
    pub fn predict(&self, series: &[f64], forecast_horizon: usize) -> Vec<PredictionResult> {
        let n = series.len();
        if n < self.period * 2 {
            // Not enough data for seasonality initialization
            // Fallback to simple average or return empty
            return Vec::new();
        }

        // 1. Initialize Seasonals (first period)
        let mut seasonals = vec![0.0; self.period];
        let initial_level = series.iter().take(self.period).sum::<f64>() / self.period as f64;

        for i in 0..self.period {
            seasonals[i] = series[i] / initial_level;
        }

        // 2. Initialize Level and Trend
        let mut level = initial_level;
        let mut trend = 0.0; // Assume flat trend initially

        // 3. Train over the series (Holt-Winters iterations)
        for (i, val) in series.iter().enumerate().take(n).skip(self.period) {
            let prev_level = level;
            let prev_trend = trend;
            let season_idx = i % self.period;
            let prev_seasonal = seasonals[season_idx];

            // Update Level
            level =
                self.alpha * (val / prev_seasonal) + (1.0 - self.alpha) * (prev_level + prev_trend);

            // Update Trend
            trend = self.beta * (level - prev_level) + (1.0 - self.beta) * prev_trend;

            // Update Seasonal
            seasonals[season_idx] = self.gamma * (val / level) + (1.0 - self.gamma) * prev_seasonal;
        }

        // 4. Forecast
        let mut predictions = Vec::with_capacity(forecast_horizon);
        for h in 1..=forecast_horizon {
            let season_idx = (n + h - 1) % self.period;
            let seasonal_comp = seasonals[season_idx];

            let forecast = (level + (h as f64) * trend) * seasonal_comp;

            // Simple confidence calculation (decaying over time)
            let confidence = 1.0 - (0.05 * h as f64).min(0.9);

            predictions.push(PredictionResult {
                step: h,
                value: forecast.max(0.0), // No negative traffic
                confidence,
            });
        }

        predictions
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_holt_winters_logic() {
        let hw = HoltWinters::new(4);
        // Synthetic data with pattern: 10, 20, 30, 10 ...
        let series = vec![
            10.0, 20.0, 30.0, 10.0, 11.0, 22.0, 31.0, 11.0, 12.0, 24.0, 32.0, 12.0,
        ];

        let preds = hw.predict(&series, 2);
        assert_eq!(preds.len(), 2);

        // Next should be roughly > 10 (start of new cycle, step 1)
        println!("Pred 1: {}", preds[0].value);
        assert!(preds[0].value > 5.0);

        // Next should be roughly > 20 (step 2)
        println!("Pred 2: {}", preds[1].value);
        assert!(preds[1].value > 15.0);
    }

    #[test]
    fn test_prediction_edge_cases() {
        let hw = HoltWinters::new(24);

        // 1. Empty Series
        let empty_series: Vec<f64> = Vec::new();
        let preds_empty = hw.predict(&empty_series, 5);
        assert!(
            preds_empty.is_empty(),
            "Should return empty for empty input"
        );

        // 2. Short Series (Less than 2 * period)
        let short_series = vec![10.0; 10]; // 10 samples, need 48
        let preds_short = hw.predict(&short_series, 5);
        assert!(
            preds_short.is_empty(),
            "Should return empty for short series"
        );
    }
}
