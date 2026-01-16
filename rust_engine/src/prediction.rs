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

use crate::analytics::{HoltWinters, PredictionResult};

// [REFACTORED] Now uses crate::analytics::HoltWinters for consolidated logic.
// This module provides the high-level prediction service interface.

/// High-level prediction service for traffic forecasting.
/// Wraps HoltWinters with default campus network parameters.
pub struct PredictionService {
    model: HoltWinters,
}

impl PredictionService {
    pub fn new(period: usize) -> Self {
        Self {
            model: HoltWinters::new(period),
        }
    }

    /// Generate predictions based on historical series
    pub fn predict(&self, series: &[f64], forecast_horizon: usize) -> Vec<PredictionResult> {
        self.model.predict_batch(series, forecast_horizon)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_holt_winters_logic() {
        let ps = PredictionService::new(4);
        // Synthetic data with pattern: 10, 20, 30, 10 ...
        let series = vec![
            10.0, 20.0, 30.0, 10.0, 11.0, 22.0, 31.0, 11.0, 12.0, 24.0, 32.0, 12.0,
        ];

        let preds = ps.predict(&series, 2);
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
        let ps = PredictionService::new(24);

        // 1. Empty Series
        let empty_series: Vec<f64> = Vec::new();
        let preds_empty = ps.predict(&empty_series, 5);
        assert!(
            preds_empty.is_empty(),
            "Should return empty for empty input"
        );

        // 2. Short Series (Less than 2 * period)
        let short_series = vec![10.0; 10]; // 10 samples, need 48
        let preds_short = ps.predict(&short_series, 5);
        assert!(
            preds_short.is_empty(),
            "Should return empty for short series"
        );
    }
}
