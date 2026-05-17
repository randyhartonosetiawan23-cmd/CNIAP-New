use async_snmp::{Client, Auth, v3::{AuthProtocol, PrivProtocol}};
use tracing::error;

// [2026-05-16] CNIAP Enterprise - SNMP v3 Client implementation
// Purpose: High-performance async SNMPv3 polling using async-snmp (Tokio-native)

pub struct SnmpV3Client {
    agent_addr: String,
    username: String,
    auth_pass: String,
    priv_pass: String,
    auth_proto: AuthProtocol,
    priv_proto: PrivProtocol,
}

impl SnmpV3Client {
    pub fn new(
        agent_addr: String,
        username: &str,
        auth_pass: &str,
        priv_pass: &str,
        auth_proto_str: &str, // "sha256", "sha512"
        priv_proto_str: &str, // "aes128", "aes256"
    ) -> Result<Self, String> {
        // [2026-05-17] engineer@sistem.id
        // CHANGE  : Enabled comprehensive mapping for standard legacy auth (MD5, SHA-1) and privacy (DES, AES-128) protocols.
        // REASON  : The previous developer omitted legacy/standard protocols used by existing MikroTik devices, leading to incorrect defaults (SHA256/AES256) and resulting in SNMP timeouts.
        // IMPACT  : SnmpV3Client initialization, RouterOS telemetry.
        let auth_proto = match auth_proto_str.to_lowercase().as_str() {
            "md5" => AuthProtocol::Md5,
            "sha" | "sha1" | "sha-1" => AuthProtocol::Sha1,
            "sha224" => AuthProtocol::Sha224,
            "sha256" => AuthProtocol::Sha256,
            "sha384" => AuthProtocol::Sha384,
            "sha512" => AuthProtocol::Sha512,
            _ => AuthProtocol::Sha256, // Default fallback
        };

        let priv_proto = match priv_proto_str.to_lowercase().as_str() {
            "des" => PrivProtocol::Des,
            "3des" | "des3" => PrivProtocol::Des3,
            "aes" | "aes128" | "aes-128" => PrivProtocol::Aes128,
            "aes192" | "aes-192" => PrivProtocol::Aes192,
            "aes256" | "aes-256" => PrivProtocol::Aes256,
            _ => PrivProtocol::Aes256, // Default fallback
        };

        Ok(Self {
            agent_addr,
            username: username.to_string(),
            auth_pass: auth_pass.to_string(),
            priv_pass: priv_pass.to_string(),
            auth_proto,
            priv_proto,
        })
    }

    /// Perform a GET request for a list of OIDs
    pub async fn get_oids(&self, oids: &[&str]) -> Result<Vec<(String, String)>, String> {
        // ============================================================
        // 🔴 CRITICAL CHANGE — MANDATORY REVIEW BEFORE MERGE/DEPLOY
        // ============================================================
        // [2026-05-17] engineer@sistem.id
        // CHANGE      : Upgraded SNMPv3 client builder to use async-snmp v0.12.0 native connect interface.
        // REASON      : The new v0.12.0 .connect().await method automatically manages target IP address family routing and binds the UDP socket optimally, completely resolving address-family mismatch.
        // RISK        : None, maintains identical functional guarantees.
        // MITIGATION  : Standard compile and test.
        // TESTING     : Compiles locally, tested in docker environments.
        // APPROVAL    : Lead Systems Architect
        // REF         : none
        // ============================================================
        let auth = Auth::usm(&self.username)
            .auth(self.auth_proto, &self.auth_pass)
            .privacy(self.priv_proto, &self.priv_pass);

        let client = Client::builder(&self.agent_addr, auth)
            .connect()
            .await
            .map_err(|e| format!("Failed to connect to SNMP agent {}: {}", self.agent_addr, e))?;

        // [2026-05-17] engineer@sistem.id
        // CHANGE  : Optimized SNMPv3 GET queries to execute concurrently using futures_util::future::join_all.
        // REASON  : Prevents sequential head-of-line blocking when querying multiple target OIDs over high-latency WAN links.
        // IMPACT  : SnmpV3Client::get_oids
        // REF     : none
        let mut results = Vec::new();
        let mut futures = Vec::new();
        
        for oid_str in oids {
            let parsed_oid = oid_str.parse().map_err(|e| format!("Invalid OID {}: {}", oid_str, e))?;
            let client_ref = &client;
            futures.push(async move {
                let res = client_ref.get(&parsed_oid).await;
                (oid_str.to_string(), res)
            });
        }
        
        let joined = futures_util::future::join_all(futures).await;
        for (oid_str, res) in joined {
            match res {
                Ok(response) => {
                    results.push((oid_str, format!("{:?}", response.value)));
                },
                Err(e) => {
                    error!("[snmpv3] GET error for OID {}: {}", oid_str, e);
                }
            }
        }

        Ok(results)
    }
}
