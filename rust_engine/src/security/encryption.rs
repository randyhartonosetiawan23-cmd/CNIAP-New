// ╔══════════════════════════════════════════════════════════════════════════════╗
// ║  CNIAP - Campus Network Intelligence & Automation Platform                   ║
// ║  (c) 2026 CNIAP Enterprise Team                                             ║
// ║  Secure SDLC • Field-Level Decryption • Rust Engine (Pure Rust)             ║
// ╚══════════════════════════════════════════════════════════════════════════════╝

// [2026-05-16] Antigravity
// CHANGE  : Implemented native Fernet decryption using pure Rust crates (aes, cbc, hmac).
// REASON  : Removed dependency on openssl-sys which caused build failures. Maintains Zero-Copy/Minimal-I/O philosophy.
// IMPACT  : snmp/mod.rs, credential management.

use crate::config::resolve_secret;
use aes::Aes128;
use base64::Engine as _;
use cbc::cipher::{BlockDecryptMut, KeyIvInit};
use hmac::{Hmac, Mac};
use pbkdf2::pbkdf2;
use sha2::Sha256;
use tracing::{error, info};

type Aes128CbcDec = cbc::Decryptor<Aes128>;

pub struct FieldDecryption {
    signing_key: [u8; 16],
    encryption_key: [u8; 16],
    initialized: bool,
}

impl FieldDecryption {
    pub fn new() -> Self {
        // [2026-06-05] Codex
        // CHANGE  : Resolve SECRET_KEY through the shared secret-file aware resolver.
        // REASON  : DEV services mount secrets under /run/secrets, and direct env-only lookup made Rust SNMP credential decryption unavailable.
        // IMPACT  : Field decryption supports SECRET_KEY_FILE and literal SECRET_KEY; no secret value is logged.
        // REF     : CNIAP-DEV-SERVICE-AUDIT-2026-06-05
        let secret_key = resolve_secret("SECRET_KEY").unwrap_or_else(|| {
            error!(
                "[security] SECRET_KEY/SECRET_KEY_FILE not found. Decryption will be unavailable."
            );
            String::new()
        });

        if secret_key.is_empty() {
            return Self {
                signing_key: [0u8; 16],
                encryption_key: [0u8; 16],
                initialized: false,
            };
        }

        // Salt MUST match backend/app/security/encryption.py exactly
        let salt = b"campus-nms-field-encryption-v1";
        let mut derived_key = [0u8; 32];

        // [H01-FIX] PBKDF2-HMAC-SHA256: 100,000 iterations to match backend
        if let Err(e) =
            pbkdf2::<Hmac<Sha256>>(secret_key.as_bytes(), salt, 100_000, &mut derived_key)
        {
            error!("[security] Failed to derive encryption key: {:?}", e);
            return Self {
                signing_key: [0u8; 16],
                encryption_key: [0u8; 16],
                initialized: false,
            };
        }

        let mut signing_key = [0u8; 16];
        let mut encryption_key = [0u8; 16];
        signing_key.copy_from_slice(&derived_key[0..16]);
        encryption_key.copy_from_slice(&derived_key[16..32]);

        info!("[security] Field decryption subsystem (Pure Rust) initialized successfully.");
        Self {
            signing_key,
            encryption_key,
            initialized: true,
        }
    }

    /// Decrypts a string value if it has the "enc:" prefix.
    /// Fernet format: Version (1) | Timestamp (8) | IV (16) | Ciphertext (n) | HMAC (32)
    pub fn decrypt(&self, ciphertext: &str) -> String {
        if !ciphertext.starts_with("enc:") {
            return ciphertext.to_string();
        }

        if !self.initialized {
            error!("[security] Decryption requested but subsystem not initialized.");
            return ciphertext.to_string();
        }

        let data_b64 = &ciphertext[4..];
        let data = match base64::engine::general_purpose::URL_SAFE.decode(data_b64) {
            Ok(d) => d,
            Err(e) => {
                error!("[security] Failed to decode base64: {}", e);
                return ciphertext.to_string();
            },
        };

        if data.len() < 57 {
            // Min length: 1 + 8 + 16 + 0 + 32
            error!("[security] Token too short");
            return ciphertext.to_string();
        }

        if data[0] != 0x80 {
            // Fernet version 0x80
            error!("[security] Unsupported Fernet version: 0x{:02x}", data[0]);
            return ciphertext.to_string();
        }

        // Verify HMAC
        let msg_len = data.len() - 32;
        let msg = &data[0..msg_len];
        let token_hmac = &data[msg_len..];

        let mut hmac = Hmac::<Sha256>::new_from_slice(&self.signing_key).unwrap();
        hmac.update(msg);
        if hmac.verify_slice(token_hmac).is_err() {
            error!("[security] HMAC verification failed. Key mismatch or tampered data.");
            return ciphertext.to_string();
        }

        // Decrypt
        let iv = &data[9..25];
        let ciphertext_raw = &data[25..msg_len];

        let mut buffer = ciphertext_raw.to_vec();
        let pt = match Aes128CbcDec::new(&self.encryption_key.into(), iv.into())
            .decrypt_padded_mut::<cbc::cipher::block_padding::Pkcs7>(&mut buffer)
        {
            Ok(pt) => pt,
            Err(e) => {
                error!("[security] AES decryption failed: {:?}", e);
                return ciphertext.to_string();
            },
        };

        match String::from_utf8(pt.to_vec()) {
            Ok(s) => s,
            Err(e) => {
                error!("[security] Decrypted data is not valid UTF-8: {}", e);
                ciphertext.to_string()
            },
        }
    }
}

impl Default for FieldDecryption {
    fn default() -> Self {
        Self::new()
    }
}
