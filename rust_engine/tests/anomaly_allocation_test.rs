//! Allocation regression for repeated, non-anomalous flows from an existing source.
use std::alloc::{GlobalAlloc, Layout, System};
use std::cell::Cell;
use std::net::Ipv4Addr;

use cniap_engine::anomaly::FlowAnomalyDetector;
use cniap_engine::models::ParsedFlow;

thread_local! {
    static TRACKING: Cell<bool> = const { Cell::new(false) };
    static ALLOCATIONS: Cell<usize> = const { Cell::new(0) };
}

struct CountingAllocator;

// Count only allocations on the test thread while the warmed-up hot path runs.
unsafe impl GlobalAlloc for CountingAllocator {
    unsafe fn alloc(&self, layout: Layout) -> *mut u8 {
        let _ = TRACKING.try_with(|enabled| {
            if enabled.get() {
                let _ = ALLOCATIONS.try_with(|count| count.set(count.get() + 1));
            }
        });
        // SAFETY: Forward the unmodified layout to the system allocator.
        unsafe { System.alloc(layout) }
    }

    unsafe fn dealloc(&self, pointer: *mut u8, layout: Layout) {
        // SAFETY: The pointer and layout are those supplied by the allocation caller.
        unsafe { System.dealloc(pointer, layout) }
    }
}

#[global_allocator]
static ALLOCATOR: CountingAllocator = CountingAllocator;

#[test]
fn existing_source_does_not_allocate_a_seasonal_model_for_every_flow() {
    let detector = FlowAnomalyDetector::new();
    let flow = ParsedFlow {
        src_ip: Ipv4Addr::new(192, 0, 2, 1),
        dst_ip: Ipv4Addr::new(198, 51, 100, 1),
        src_port: 12345,
        dst_port: 443,
        protocol: 6,
        packets: 1,
        bytes: 100,
        tcp_flags: 0,
        timestamp: 1,
        exporter: Ipv4Addr::new(192, 0, 2, 254),
        nas_id: Some(1),
    };
    for _ in 0..100 {
        assert!(detector.check_flow(&flow).is_empty());
    }
    ALLOCATIONS.with(|count| count.set(0));
    TRACKING.with(|enabled| enabled.set(true));
    for _ in 0..10_000 {
        assert!(detector.check_flow(&flow).is_empty());
    }
    TRACKING.with(|enabled| enabled.set(false));
    let allocations = ALLOCATIONS.with(Cell::get);
    eprintln!("allocations_for_10000_warmed_flows={allocations}");
    assert!(
        allocations < 100,
        "warmed-up flow path allocated {allocations} times"
    );
}
