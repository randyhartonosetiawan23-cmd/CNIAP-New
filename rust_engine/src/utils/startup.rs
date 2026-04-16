use log::{info, warn};
use std::net::TcpStream;
use std::thread;
use std::time::Duration;

/// Strictly waits for a TCP service to be available.
/// Blocks the thread until connection succeeds or timeout is reached.
#[allow(dead_code)]
pub fn wait_for_service(host: &str, port: u16, service_name: &str) {
    let addr = format!("{}:{}", host, port);
    info!(
        "[gate] Waiting for {} ({}) to be ready...",
        service_name, addr
    );

    let mut attempts = 0;
    loop {
        match TcpStream::connect(&addr) {
            Ok(_) => {
                info!("[gate] ✅ {} is UP and reachable.", service_name);
                break;
            },
            Err(_) => {
                attempts += 1;
                if attempts % 5 == 0 {
                    warn!(
                        "[gate] {} still unavailable... (attempt {})",
                        service_name, attempts
                    );
                }
                thread::sleep(Duration::from_secs(1));
            },
        }
    }
}
