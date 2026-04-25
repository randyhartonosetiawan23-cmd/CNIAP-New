import hashlib
import struct


class FeistelCipher:
    """
    Simple Feistel Cipher implementation for generating unique random IDs
    from sequential integers (1, 2, 3...) without database lookups.

    Ideal for bulk generation of Voucher Codes or User IDs.

    Security Note:
    - Uses SHA256-based round function for cryptographic strength
    - Bijective mapping: each input maps to exactly one unique output
    - NOT suitable for security-critical encryption (use AES-256-GCM instead)
    """

    def __init__(self, key: str, rounds: int = 4) -> None:
        self.key = key.encode()
        self.rounds = rounds

    def _round_function(self, val: int, round_idx: int) -> int:
        """Round function using SHA256 HMAC-like derivation."""
        data = struct.pack(">II", val, round_idx) + self.key
        hash_bytes = hashlib.sha256(data).digest()
        # Extract first 4 bytes as integer
        result = struct.unpack(">I", hash_bytes[:4])[0]
        return int(result)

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
        Decrypt back to original integer (for verification if needed).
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
        Generate alphanumeric code from sequence ID.
        Example: generate_code(1) -> "ABC-7X9Z"
        """
        # Encrypt sequence ID (e.g., 1) into a large random number (e.g., 2841905)
        encrypted = self.encrypt(sequence_id)

        # Convert to Hex for readability
        # Using simple 8-digit hex format
        code = f"{encrypted:08X}"

        if prefix:
            return f"{prefix}-{code}"
        return code
