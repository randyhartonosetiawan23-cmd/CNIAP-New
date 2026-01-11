import hashlib
import struct


class FeistelCipher:
    """
    Implementasi Feistel Cipher sederhana untuk menghasilkan ID unik acak
    dari sequence integer (1, 2, 3...) tanpa perlu cek database.

    Cocok untuk generate Voucher Code atau User ID massal.
    """

    def __init__(self, key: str, rounds: int = 4) -> None:
        self.key = key.encode()
        self.rounds = rounds

    def _round_function(self, val: int, round_idx: int) -> int:
        """Fungsi round menggunakan SHA256 HMAC-like logic."""
        data = struct.pack(">II", val, round_idx) + self.key
        hash_bytes = hashlib.sha256(data).digest()
        # Ambil 4 byte pertama sebagai integer
        return struct.unpack(">I", hash_bytes[:4])[0]

    def encrypt(self, val: int, bits: int = 32) -> int:
        """
        Encrypt integer `val` menjadi integer acak lain dalam range `bits`.
        """
        mask = (1 << (bits // 2)) - 1
        left = (val >> (bits // 2)) & mask
        right = val & mask

        for i in range(self.rounds):
            new_right = left ^ (self._round_function(right, i) & mask)
            left = right
            right = new_right

        return (left << (bits // 2)) | right

    def decrypt(self, val: int, bits: int = 32) -> int:
        """
        Decrypt kembali ke integer asal (untuk verifikasi jika perlu).
        """
        mask = (1 << (bits // 2)) - 1
        left = (val >> (bits // 2)) & mask
        right = val & mask

        for i in reversed(range(self.rounds)):
            new_left = right ^ (self._round_function(left, i) & mask)
            right = left
            left = new_left

        return (left << (bits // 2)) | right

    def generate_code(self, sequence_id: int, prefix: str = "") -> str:
        """
        Generate kode alphanumeric dari sequence ID.
        Contoh: generate_code(1) -> "ABC-7X9Z"
        """
        # Encrypt sequence ID (misal 1) jadi angka acak besar (misal 2841905)
        encrypted = self.encrypt(sequence_id)

        # Convert ke Hex atau Base32 agar readable
        # Kita pakai Hex sederhana 8 digit
        code = f"{encrypted:08X}"

        if prefix:
            return f"{prefix}-{code}"
        return code
