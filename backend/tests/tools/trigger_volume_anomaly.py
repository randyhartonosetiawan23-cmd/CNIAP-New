import argparse
import logging
import socket
import struct
import time


def send_fake_volume_anomaly(
    dst_ip: str = "127.0.0.1",
    dst_port: int = 2055,
    mb_size: int = 150,
) -> None:
    """
    Sends a single NetFlow v5 packet with an inflated byte count
    to trigger the VolumeAnomaly detector in Rust Engine.

    Default threshold in Rust is 100MB. We send 150MB by default.
    """
    sock = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)

    # Header Construction (24 bytes)
    version = 5
    flow_count = 1
    # sys_uptime is milliseconds since boot.
    # To fit in 32-bit int (max ~49 days), we simulate a recent boot (e.g. 1 hour uptime)
    sys_uptime = 3600 * 1000  # 1 hour in ms
    unix_secs = int(time.time())
    unix_nsecs = 0
    flow_seq = 1
    engine_type = 0
    engine_id = 0
    sampling_interval = 0

    header = struct.pack(
        "!HHIIIIBBH",
        version,
        flow_count,
        sys_uptime,
        unix_secs,
        unix_nsecs,
        flow_seq,
        engine_type,
        engine_id,
        sampling_interval,
    )

    # Record Construction (48 bytes)
    src_addr = socket.inet_aton("192.168.1.100")  # Fake Source ID
    dst_addr = socket.inet_aton("10.0.0.5")  # Fake Dest IP
    next_hop = socket.inet_aton("192.168.1.1")
    input_if = 1
    output_if = 2

    d_pkts = 10000
    d_octets = mb_size * 1000 * 1000  # Convert MB to bytes

    first = sys_uptime - 1000
    last = sys_uptime
    record_src_port = 443
    record_dst_port = 80
    pad1 = 0
    tcp_flags = 0x10  # ACK
    prot = 6  # TCP
    tos = 0
    src_as = 0
    dst_as = 0
    src_mask = 24
    dst_mask = 24
    pad2 = 0

    record = struct.pack(
        "!4s4s4sHHIIIIHHB3BHHBHH",
        src_addr,
        dst_addr,
        next_hop,
        input_if,
        output_if,
        d_pkts,
        d_octets,
        first,
        last,
        record_src_port,
        record_dst_port,
        pad1,
        tcp_flags,
        prot,
        tos,
        src_as,
        dst_as,
        src_mask,
        dst_mask,
        pad2,
    )

    packet = header + record

    logging.basicConfig(level=logging.INFO, format="%(message)s")
    logger = logging.getLogger("trigger_anomaly")

    logger.info(f"[*] Sending FAKE NetFlow v5 packet to {dst_ip}:{dst_port}")
    logger.info(f"    - Payload: {d_octets} bytes ({mb_size} MB)")
    logger.info("    - Source:  192.168.1.100")
    logger.info("    - Expectation: Should trigger VolumeAnomaly")

    sock.sendto(packet, (dst_ip, dst_port))
    logger.info("[+] Packet sent.")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(
        description="Trigger VolumeAnomaly by sending a massive FAKE NetFlow packet",
    )
    parser.add_argument("--ip", type=str, default="127.0.0.1", help="Destination IP")
    parser.add_argument("--port", type=int, default=2055, help="NetFlow Port")
    parser.add_argument("--mb", type=int, default=150, help="Size in MB")

    args = parser.parse_args()
    send_fake_volume_anomaly(args.ip, args.port, args.mb)
