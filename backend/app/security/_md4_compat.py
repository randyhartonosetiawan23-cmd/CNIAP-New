"""Pure Python MD4 implementation for NT-Hash compatibility.

This is a minimal, focused MD4 implementation used solely for
RADIUS MSCHAPv2 NT-Hash generation when hashlib.md4 is unavailable
(OpenSSL 3.x disables MD4 by default).

Based on RFC 1320: The MD4 Message-Digest Algorithm
https://tools.ietf.org/html/rfc1320

WARNING: MD4 is cryptographically broken. Use only for legacy
compatibility (RADIUS MSCHAPv2). DO NOT use for new applications.
"""

import struct


class MD4:
    """Pure Python MD4 implementation for RADIUS NT-Hash."""

    def __init__(self) -> None:
        self.h = [0x67452301, 0xEFCDAB89, 0x98BADCFE, 0x10325476]
        self.buffer = b""
        self.counter = 0

    @staticmethod
    def _f(x: int, y: int, z: int) -> int:
        return (x & y) | (~x & z)

    @staticmethod
    def _g(x: int, y: int, z: int) -> int:
        return (x & y) | (x & z) | (y & z)

    @staticmethod
    def _h(x: int, y: int, z: int) -> int:
        return x ^ y ^ z

    @staticmethod
    def _rotleft(value: int, amount: int) -> int:
        """Rotate left (circular left shift)."""
        value &= 0xFFFFFFFF
        return ((value << amount) | (value >> (32 - amount))) & 0xFFFFFFFF

    def _process_block(self, block: bytes) -> None:
        """Process a single 512-bit block."""
        x = list(struct.unpack("<16I", block))

        a, b, c, d = self.h

        # Round 1
        indices = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15]
        shifts = [3, 7, 11, 19]
        for i in range(16):
            k = indices[i]
            s = shifts[i % 4]
            a = self._rotleft((a + self._f(b, c, d) + x[k]) & 0xFFFFFFFF, s)
            a, b, c, d = d, a, b, c

        # Round 2
        indices = [0, 4, 8, 12, 1, 5, 9, 13, 2, 6, 10, 14, 3, 7, 11, 15]
        shifts = [3, 5, 9, 13]
        for i in range(16):
            k = indices[i]
            s = shifts[i % 4]
            a = self._rotleft(
                (a + self._g(b, c, d) + x[k] + 0x5A827999) & 0xFFFFFFFF,
                s,
            )
            a, b, c, d = d, a, b, c

        # Round 3
        indices = [0, 8, 4, 12, 2, 10, 6, 14, 1, 9, 5, 13, 3, 11, 7, 15]
        shifts = [3, 9, 11, 15]
        for i in range(16):
            k = indices[i]
            s = shifts[i % 4]
            a = self._rotleft(
                (a + self._h(b, c, d) + x[k] + 0x6ED9EBA1) & 0xFFFFFFFF,
                s,
            )
            a, b, c, d = d, a, b, c

        # Update hash values
        self.h[0] = (self.h[0] + a) & 0xFFFFFFFF
        self.h[1] = (self.h[1] + b) & 0xFFFFFFFF
        self.h[2] = (self.h[2] + c) & 0xFFFFFFFF
        self.h[3] = (self.h[3] + d) & 0xFFFFFFFF

    def update(self, data: bytes) -> None:
        """Update hash with new data."""
        if isinstance(data, str):
            data = data.encode("utf-8")

        self.counter += len(data)
        data = self.buffer + data

        # Process complete 64-byte blocks
        for i in range(0, len(data) - 63, 64):
            self._process_block(data[i : i + 64])

        # Keep remaining data in buffer
        self.buffer = data[-(len(data) % 64) :]

    def digest(self) -> bytes:
        """Return the digest as bytes."""
        # Create padding
        # The message is padded so that its length is 56 bytes (448 bits) mod 64
        mdi = self.counter % 64
        padlen = (56 - mdi) if mdi < 56 else (120 - mdi)

        # Padding: 0x80 followed by zeros
        padding = b"\x80" + (b"\x00" * (padlen - 1))

        # Append length in bits as 64-bit little-endian
        length = struct.pack("<Q", self.counter * 8)

        # Make a copy to not modify the original state
        temp = MD4()
        temp.h = self.h[:]
        temp.buffer = self.buffer
        temp.counter = self.counter

        temp.update(padding)
        temp.update(length)

        # Return hash as bytes (little-endian)
        return struct.pack("<4I", *temp.h)

    def hexdigest(self) -> str:
        """Return the digest as a hex string."""
        return self.digest().hex()


def md4(data: bytes = b"") -> MD4:
    """Convenience function to create MD4 instance."""
    m = MD4()
    if data:
        m.update(data)
    return m
