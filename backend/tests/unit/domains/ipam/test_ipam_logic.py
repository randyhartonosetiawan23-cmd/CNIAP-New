from ipaddress import ip_address, ip_network


def test_ipam_subnet_overlap_logic():
    """
    Test logic for detecting subnet overlaps.

    Scenario:
    - Net A: 192.168.1.0/24
    - Net B: 192.168.1.128/25 (Subnet of A) -> Overlap
    - Net C: 192.168.2.0/24 -> No Overlap
    """
    net_a = ip_network("192.168.1.0/24")
    net_b = ip_network("192.168.1.128/25")
    net_c = ip_network("192.168.2.0/24")

    # B is inside A
    assert net_a.overlaps(net_b)
    # A overlaps B
    assert net_b.overlaps(net_a)

    # A disjoint C
    assert not net_a.overlaps(net_c)


def test_ipam_utilization_calculation():
    """Test calculation of subnet utilization."""
    total_hosts = 254  # /24
    used_ips = 50

    utilization_percent = (used_ips / total_hosts) * 100
    assert abs(utilization_percent - 19.68) < 0.1


def test_validate_gateway_in_subnet():
    """Test gateway validation."""
    subnet = ip_network("10.0.0.0/24")
    valid_gw = ip_address("10.0.0.1")
    invalid_gw = ip_address("10.0.1.1")

    assert valid_gw in subnet
    assert invalid_gw not in subnet
