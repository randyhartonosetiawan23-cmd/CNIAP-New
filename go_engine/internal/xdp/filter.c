// +build ignore

#include <linux/bpf.h>
#include <linux/in.h>
#include <linux/if_ether.h>
#include <linux/ip.h>
#include <linux/types.h>
#include <bpf/bpf_helpers.h>

// BPF Map: Blacklist (IP -> Counter)
// Key: Source IP (u32), Value: Packet Count (u64)
// Max entries: 100,000 IPs
struct {
    __uint(type, BPF_MAP_TYPE_HASH);
    __uint(max_entries, 100000);
    __type(key, __u32);
    __type(value, __u64);
} blacklist SEC(".maps");

// BPF Map: Metrics (Action -> Count)
// Key: 0=Pass, 1=Drop
struct {
    __uint(type, BPF_MAP_TYPE_ARRAY);
    __uint(max_entries, 2);
    __type(key, __u32);
    __type(value, __u64);
} metrics SEC(".maps");

SEC("xdp_drop")
int xdp_prog(struct xdp_md *ctx) {
    void *data_end = (void *)(long)ctx->data_end;
    void *data = (void *)(long)ctx->data;
    
    // 1. Parse Ethernet Header
    struct ethhdr *eth = data;
    if ((void *)(eth + 1) > data_end)
        return XDP_PASS;

    // Only handle IPv4 (ETH_P_IP = 0x0800)
    // Note: htons(ETH_P_IP) constant 0x0800 is usually 8 in host order depending on endianness logic
    // We assume standard network byte order check
    if (eth->h_proto != __constant_htons(ETH_P_IP))
        return XDP_PASS;

    // 2. Parse IPv4 Header
    struct iphdr *ip = (void *)(eth + 1);
    if ((void *)(ip + 1) > data_end)
        return XDP_PASS;

    __u32 src_ip = ip->saddr;
    
    // 3. Lookup in Blacklist
    __u64 *rule_exists = bpf_map_lookup_elem(&blacklist, &src_ip);
    if (rule_exists) {
        // FOUND IN BLACKLIST -> DROP
        
        // Update Hit Counter (Atomic Add)
        __sync_fetch_and_add(rule_exists, 1);
        
        // Update Drop Metrics
        __u32 key_drop = 1;
        __u64 *drop_cnt = bpf_map_lookup_elem(&metrics, &key_drop);
        if (drop_cnt)
            __sync_fetch_and_add(drop_cnt, 1);
            
        return XDP_DROP;
    }

    // 4. Pass (Not Blacklisted)
    __u32 key_pass = 0;
    __u64 *pass_cnt = bpf_map_lookup_elem(&metrics, &key_pass);
    if (pass_cnt)
        __sync_fetch_and_add(pass_cnt, 1);

    return XDP_PASS;
}

char _license[] SEC("license") = "GPL";
