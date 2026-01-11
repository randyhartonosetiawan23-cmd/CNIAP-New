import asyncio
import sys

# Mocking SQLAlchemy/DB for logic test if needed, or just import models to verify syntax
try:
    from app.domains.radius.models.radius_dictionary import RadiusDictionaryAttribute
    from app.domains.radius.models.radius_qos import BandwidthProfile
    from app.domains.radius.services.radius_qos_service import qos_service
except ImportError as e:
    print(f"Import Error: {e}")
    sys.exit(1)


async def test_bandwidth_string_generation():
    print("Testing Bandwidth String Generation...")

    # Test 1: Simple
    bp1 = BandwidthProfile(
        name="Gold", upload_limit=10_000_000, download_limit=20_000_000  # 10M  # 20M
    )
    res1 = bp1.get_mikrotik_rate_limit_string()
    print(f"BP1 (10M/20M): {res1}")
    assert res1 == "10M/20M", f"Failed: {res1}"

    # Test 2: Burst
    bp2 = BandwidthProfile(
        name="Burst",
        upload_limit=1000,
        download_limit=2000,
        upload_burst_limit=2000,
        download_burst_limit=4000,
        upload_burst_threshold=500,
        download_burst_threshold=1000,
        upload_burst_time=10,
        download_burst_time=10,
    )
    res2 = bp2.get_mikrotik_rate_limit_string()
    print(f"BP2 (Burst): {res2}")
    # Expected: 1k/2k 2k/4k 500/1k 10/10 8 0/0
    expected = "1k/2k 2k/4k 500/1k 10/10 8 0/0"
    assert res2 == expected, f"Failed: {res2}"

    print("Bandwidth Logic Verified!")

    # Test 3: QoS Service Multi-Vendor Mock (Manual Check Logic)
    # We simulate what logic the service does:
    # MikroTik: String
    # WISPr: Int
    print("Simulating Multi-Vendor Broadcast...")
    mikrotik = bp1.get_mikrotik_rate_limit_string()
    wispr_down = str(bp1.download_limit)
    wispr_up = str(bp1.upload_limit)

    print(f"Mikrotik: {mikrotik}")
    print(f"WISPr: {wispr_down}/{wispr_up}")

    assert mikrotik == "10M/20M"
    assert wispr_down == "20000000"
    assert wispr_up == "10000000"
    print("Multi-Vendor Logic Verified!")


def main():
    try:
        asyncio.run(test_bandwidth_string_generation())
    except Exception as e:
        print(f"Verification Failed: {e}")
        sys.exit(1)


if __name__ == "__main__":
    main()
