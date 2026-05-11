"""
Script untuk mendekripsi NAS secret dari database.
Menggunakan SECRET_KEY yang sama dengan aplikasi.
"""

import base64
import hashlib

from cryptography.fernet import Fernet

# SECRET_KEY dari .env (sama persis dengan yang di container backend)
SECRET_KEY = "dev_secret_key_insecure_do_not_use_in_prod_12345"

# Nilai enc: dari database
encrypted_secret = "enc:gAAAAABp7r8KJto3lcC6jVj-HLAT2rAew-nG_CB-qwOwFRc9rY1ug4sF0Rz5mjU-Nw0Umm7z_lIEz_16i0zHHQwal5IQRaD0_A=="

# Derive key (sama persis dengan encryption.py)
salt = b"campus-nms-field-encryption-v1"
derived_key = hashlib.pbkdf2_hmac(
    "sha256",
    SECRET_KEY.encode("utf-8"),
    salt,
    iterations=100_000,
    dklen=32,
)
fernet_key = base64.urlsafe_b64encode(derived_key)
f = Fernet(fernet_key)

# Dekripsi
ciphertext = encrypted_secret[4:]  # Hapus "enc:"
try:
    decrypted = f.decrypt(ciphertext.encode("utf-8")).decode("utf-8")
    print(f"[OK] NAS Secret (plaintext): '{decrypted}'")
    print("[INFO] Pastikan secret ini sama persis dengan yang dikonfigurasi di MikroTik.")
except Exception as e:
    print(f"[ERROR] Gagal dekripsi: {e}")
