import socket
import struct
import time


def send_netflow_v5(
    dst_ip: str = "127.0.0.1", dst_port: int = 2055, count: int = 1
) -> None:
    sock = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)

    # Header Construction (24 bytes)
    version = 5
    flow_count = 1
    sys_uptime = int(time.time() * 1000)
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
    src_addr = socket.inet_aton("192.168.1.100")
    dst_addr = socket.inet_aton("10.0.0.5")
    next_hop = socket.inet_aton("192.168.1.1")
    input_if = 1
    output_if = 2
    d_pkts = 150
    d_octets = 150000
    first = sys_uptime - 1000
    last = sys_uptime
    src_port = 443
    dst_port = 56789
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
        src_port,
        dst_port,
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

    packet = header + (record * count)

    for i in range(count):
        print(
            f"Sending NetFlow v5 packet ({len(packet)} bytes) to {dst_ip}:{dst_port}..."
        )
        sock.sendto(packet, (dst_ip, dst_port))
        time.sleep(0.1)

    print("Done.")


if __name__ == "__main__":
    send_netflow_v5()
