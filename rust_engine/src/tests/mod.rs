//! Integration-style property and unit tests that span multiple modules.
//! These tests are compiled only in test mode.

#[cfg(test)]
pub mod anomaly_pruning_props;

#[cfg(test)]
pub mod anomaly_regression_props;

#[cfg(test)]
pub mod prop_allowlist;
