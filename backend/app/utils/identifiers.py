import os
import time
import uuid

# ==============================================================================
# UUIDv7 Generator (RFC 9562)
# ==============================================================================


def uuid7() -> uuid.UUID:
    """
    Generate a UUIDv7 (Time-Sortable UUID).

    Structure (128 bits):
    - 48 bits: Unix timestamp in milliseconds.
    - 12 bits: Random data (plus version 7).
    - 62 bits: Random data (plus variant 2).

    Benefits:
    - Time-ordered: Reduces B-Tree index fragmentation in databases (better INSERT performance).
    - Sortable: Can be sorted chronologically as raw bytes or string.
    - Collision resistant: 74 bits of entropy per millisecond.
    """

    # 1. Get current time in milliseconds (48 bits)
    # time.time_ns() returns nanoseconds. // 1_000_000 to get ms.
    unix_ts_ms = time.time_ns() // 1_000_000

    # 2. Get 10 bytes (80 bits) of random data
    # We need 74 bits of entropy total (12 + 62).
    # struct.pack('>Q') gives 8 bytes (64 bits). We need slightly more.
    # Let's generate 16 bytes and mask/shift, or just use os.urandom.
    # The simplest rigorous way:

    rand_bytes = os.urandom(10)

    # 3. Construct the 128-bit integer

    # High 64 bits:
    # 48 bits timestamp | 4 bits verify | 12 bits rand_a
    # We place version '7' (0111) at bit 48-51.

    # timestamp (48 bits) << 16 gives us room for the next 16 bits.
    # We fill those 16 bits: 4 bits version + 12 bits random.

    # Extract high and low parts from random bytes
    # We need 74 random bits.
    # rand_a: 12 bits
    # rand_b: 62 bits

    # Let's unpack random bytes as integers for easier bitwise ops.
    # 10 bytes = 80 bits. We use 74 constraints.
    rand_int = int.from_bytes(rand_bytes, byteorder="big")

    # Mask to keep 74 bits
    rand_74 = rand_int & ((1 << 74) - 1)

    # Split rand_74 into rand_a (top 12 bits) and rand_b (bottom 62 bits)
    rand_a = (rand_74 >> 62) & 0xFFF
    rand_b = rand_74 & ((1 << 62) - 1)

    # Build High 64 bits
    uuid_high = (unix_ts_ms << 16) | (0x7 << 12) | rand_a

    # Build Low 64 bits
    # Variant is 10xx (binary) -> 0x2 (2 bits: 10)
    uuid_low = (0x2 << 62) | rand_b

    # Combine
    uuid_int = (uuid_high << 64) | uuid_low

    return uuid.UUID(int=uuid_int)
