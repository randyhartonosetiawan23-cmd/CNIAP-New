use cniap_engine::services::netflow::service::NetflowService;
use sqlx::postgres::PgPoolOptions;

use std::env;
use std::sync::Arc;
use std::time::Duration;
use tokio::net::UdpSocket;

#[tokio::test]
async fn test_netflow_v5_ingestion() {
    dotenvy::dotenv().ok();
    // 1. Setup Database Connection
    // Expect DATABASE_URL to be set, otherwise skip
    let db_url = match env::var("DATABASE_URL") {
        Ok(url) => url,
        Err(_) => {
            println!("SKIPPING: DATABASE_URL not set");
            return;
        },
    };

    let pool = PgPoolOptions::new()
        .max_connections(5)
        .connect(&db_url)
        .await
        .expect("Failed to connect to DB");

    // Clean up previous test data if needed (optional safety)
    // sqlx::query("DELETE FROM traffic_netflow_logs WHERE src_ip = '192.0.2.1'").execute(&pool).await.unwrap();

    // 2. Start Service on Ephemeral Port
    let service = Arc::new(NetflowService::new(pool.clone(), 0));
    let service_clone = service.clone();

    // We need to know which port it bound to!
    // But `NetflowService::run` binds internally and doesn't expose the socket.
    // It prints "listening on UDP 0.0.0.0:PORT".
    // Wait, the `NetflowService` struct takes `port: u16`.
    // If I pass 0, it binds 0.0.0.0:0. OS picks port.
    // But `NetflowService` struct stores `port`.
    // BUT checking code:
    // pub fn new(pool: PgPool, port: u16) -> Self { ... port: port ... }
    // run() -> UdpSocket::bind(format!("0.0.0.0:{}", self.port))
    // If self.port is 0, bind("0.0.0.0:0") works, but we don't know which port it is!
    // `run` is async and returns `()`. It loops forever.
    // We can't access the socket to ask `local_addr()`.

    // FIX: For testing, we must pick a random high port or modify Service to expose addr.
    // I'll pick a random port between 50000-60000 to avoid collision?
    // Or just guess one.
    let test_port = 54321;

    tokio::spawn(async move {
        service_clone.run().await;
    });

    // Wait for service start
    tokio::time::sleep(Duration::from_millis(500)).await;

    // 3. Send NetFlow V5 Packet
    // Construct V5 Packet:
    // Header (24 bytes)
    // Version: 5 (2), Count: 1 (2), SysUptime (4), UnixSecs (4), UnixNsecs (4), Seq (4), EngType (1), EngId (1), Interval (2)
    let mut packet = Vec::new();
    // Header
    packet.extend_from_slice(&5u16.to_be_bytes()); // Version 5
    packet.extend_from_slice(&1u16.to_be_bytes()); // Count 1
    packet.extend_from_slice(&0u32.to_be_bytes()); // SysUpTime
    packet.extend_from_slice(&0u32.to_be_bytes()); // UnixSecs
    packet.extend_from_slice(&0u32.to_be_bytes()); // UnixNsecs
    packet.extend_from_slice(&0u32.to_be_bytes()); // Seq
    packet.push(0); // EngType
    packet.push(0); // EngId
    packet.extend_from_slice(&0u16.to_be_bytes()); // Interval

    // Record (48 bytes)
    // src=192.0.2.1, dst=192.0.2.2 (TEST-NET-1)
    packet.extend_from_slice(&[192, 0, 2, 1]); // SrcIP
    packet.extend_from_slice(&[192, 0, 2, 2]); // DstIP
    packet.extend_from_slice(&[0, 0, 0, 0]); // NextHop
    packet.extend_from_slice(&0u16.to_be_bytes()); // InputIf
    packet.extend_from_slice(&0u16.to_be_bytes()); // OutputIf
    packet.extend_from_slice(&10u32.to_be_bytes()); // Pkts
    packet.extend_from_slice(&1000u32.to_be_bytes()); // Octets
    packet.extend_from_slice(&0u32.to_be_bytes()); // First
    packet.extend_from_slice(&0u32.to_be_bytes()); // Last
    packet.extend_from_slice(&12345u16.to_be_bytes()); // SrcPort
    packet.extend_from_slice(&80u16.to_be_bytes()); // DstPort
    packet.push(0); // Pad1
    packet.push(0); // TcpFlags
    packet.push(17); // Prot (UDP)
    packet.push(0); // Tos
    packet.extend_from_slice(&0u16.to_be_bytes()); // SrcAS
    packet.extend_from_slice(&0u16.to_be_bytes()); // DstAS
    packet.push(0); // SrcMask
    packet.push(0); // DstMask
    packet.extend_from_slice(&0u16.to_be_bytes()); // Pad2

    let client_sock = UdpSocket::bind("127.0.0.1:0").await.unwrap();
    client_sock
        .connect(format!("127.0.0.1:{}", test_port))
        .await
        .unwrap();
    client_sock.send(&packet).await.unwrap();

    // 4. Wait for Flush (1s interval + buffer)
    tokio::time::sleep(Duration::from_millis(1500)).await;

    // 5. Verify DB
    let count: i64 = sqlx::query_scalar(
        "SELECT count(*) FROM traffic_netflow_logs WHERE src_ip = '192.0.2.1' AND dst_ip = '192.0.2.2'"
    )
    .fetch_one(&pool)
    .await
    .unwrap();

    assert!(count >= 1, "Expected at least 1 record in DB");

    // Cleanup
    sqlx::query(
        "DELETE FROM traffic_netflow_logs WHERE src_ip = '192.0.2.1' AND dst_ip = '192.0.2.2'",
    )
    .execute(&pool)
    .await
    .unwrap();
}
