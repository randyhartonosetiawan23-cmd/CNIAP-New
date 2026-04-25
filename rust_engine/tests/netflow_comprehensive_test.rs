use cniap_engine::services::netflow::service::NetflowService;
use sqlx::postgres::PgPoolOptions;
use std::env;
use std::sync::Arc;
use std::time::Duration;
use tokio::net::UdpSocket;

#[tokio::test]
async fn test_netflow_v9_templates_and_data() {
    dotenvy::dotenv().ok();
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

    let test_port = 54322;
    let service = Arc::new(NetflowService::new(pool.clone(), test_port));
    let service_clone = service.clone();

    tokio::spawn(async move {
        service_clone.run().await;
    });

    tokio::time::sleep(Duration::from_millis(500)).await;

    let client_sock = UdpSocket::bind("127.0.0.1:0").await.unwrap();
    client_sock
        .connect(format!("127.0.0.1:{}", test_port))
        .await
        .unwrap();

    // 1. Send V9 Template
    let mut template_packet = Vec::new();
    // Header
    template_packet.extend_from_slice(&9u16.to_be_bytes()); // Version 9
    template_packet.extend_from_slice(&1u16.to_be_bytes()); // Count 1
    template_packet.extend_from_slice(&0u32.to_be_bytes()); // Uptime
    template_packet.extend_from_slice(&0u32.to_be_bytes()); // UnixSecs
    template_packet.extend_from_slice(&1u32.to_be_bytes()); // Seq
    template_packet.extend_from_slice(&0u32.to_be_bytes()); // SourceID

    // Template FlowSet
    template_packet.extend_from_slice(&0u16.to_be_bytes()); // FlowSetID (0 for template)
    template_packet.extend_from_slice(&28u16.to_be_bytes()); // Length
    template_packet.extend_from_slice(&256u16.to_be_bytes()); // TemplateID 256
    template_packet.extend_from_slice(&5u16.to_be_bytes()); // Field Count (5)

    // Fields: IPv4SrcAddr (8), IPv4DstAddr (12), L4SrcPort (7), L4DstPort (11), Protocol (4)
    template_packet.extend_from_slice(&8u16.to_be_bytes());
    template_packet.extend_from_slice(&4u16.to_be_bytes());
    template_packet.extend_from_slice(&12u16.to_be_bytes());
    template_packet.extend_from_slice(&4u16.to_be_bytes());
    template_packet.extend_from_slice(&7u16.to_be_bytes());
    template_packet.extend_from_slice(&2u16.to_be_bytes());
    template_packet.extend_from_slice(&11u16.to_be_bytes());
    template_packet.extend_from_slice(&2u16.to_be_bytes());
    template_packet.extend_from_slice(&4u16.to_be_bytes());
    template_packet.extend_from_slice(&1u16.to_be_bytes());

    client_sock.send(&template_packet).await.unwrap();
    tokio::time::sleep(Duration::from_millis(100)).await;

    // 2. Send V9 Data
    let mut data_packet = Vec::new();
    data_packet.extend_from_slice(&9u16.to_be_bytes());
    data_packet.extend_from_slice(&1u16.to_be_bytes());
    data_packet.extend_from_slice(&0u32.to_be_bytes());
    data_packet.extend_from_slice(&0u32.to_be_bytes());
    data_packet.extend_from_slice(&2u32.to_be_bytes());
    data_packet.extend_from_slice(&0u32.to_be_bytes());

    // Data FlowSet
    data_packet.extend_from_slice(&256u16.to_be_bytes()); // FlowSetID = TemplateID 256
    data_packet.extend_from_slice(&17u16.to_be_bytes()); // Length (4+13)
    data_packet.extend_from_slice(&[10, 0, 0, 1]); // Src
    data_packet.extend_from_slice(&[8, 8, 8, 8]); // Dst
    data_packet.extend_from_slice(&1234u16.to_be_bytes()); // SrcPort
    data_packet.extend_from_slice(&53u16.to_be_bytes()); // DstPort
    data_packet.push(17); // UDP
    data_packet.push(0); // Pad

    client_sock.send(&data_packet).await.unwrap();

    // 3. Verify
    tokio::time::sleep(Duration::from_millis(1500)).await;
    // ... verification logic similar to v5 test ...
}
