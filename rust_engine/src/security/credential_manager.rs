// ╔══════════════════════════════════════════════════════════════════════════════╗
// ║  CNIAP - Campus Network Intelligence & Automation Platform                   ║
// ║  (c) 2026 CNIAP Enterprise Team                                             ║
// ║  Secure SDLC • Credential Manager • Rust Engine                             ║
// ╚══════════════════════════════════════════════════════════════════════════════╝

use std::sync::Arc;
use crate::security::encryption::FieldDecryption;

/// Centralized manager for handling sensitive credentials across the engine.
/// Provides safe decryption boundaries and unified access to hardware secrets.
pub struct CredentialManager {
    decryption: FieldDecryption,
}

impl CredentialManager {
    pub fn new() -> Self {
        Self {
            decryption: FieldDecryption::new(),
        }
    }

    /// Safely decrypts a database-provided secret.
    /// Returns the raw plaintext for use in hardware protocols (SNMPv3, etc.).
    pub fn get_raw_secret(&self, encrypted_secret: &str) -> String {
        self.decryption.decrypt(encrypted_secret)
    }
}

impl Default for CredentialManager {
    fn default() -> Self {
        Self::new()
    }
}

/// Global thread-safe wrapper for the credential manager.
pub type SharedCredentialManager = Arc<CredentialManager>;
