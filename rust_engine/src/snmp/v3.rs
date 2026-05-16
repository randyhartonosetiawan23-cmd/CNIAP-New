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
        let auth_proto = match auth_proto_str.to_lowercase().as_str() {
            "sha256" => AuthProtocol::Sha256,
            "sha384" => AuthProtocol::Sha384,
            "sha512" => AuthProtocol::Sha512,
            _ => AuthProtocol::Sha256, // Default to SHA256 for 2026 standards
        };

        let priv_proto = match priv_proto_str.to_lowercase().as_str() {
            "aes128" => PrivProtocol::Aes128,
            "aes192" => PrivProtocol::Aes192,
            "aes256" => PrivProtocol::Aes256,
            _ => PrivProtocol::Aes256, // Default to AES256 for 2026 standards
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
        // [2026-05-16] engineer@sistem.id
        // CHANGE  : Removed redundant .clone() calls on Copy types AuthProtocol and PrivProtocol.
        // REASON  : Resolve clippy warning (clone_on_copy).
        // IMPACT  : SNMP v3 client request setup
        // REF     : none
        let auth = Auth::usm(&self.username)
            .auth(self.auth_proto, &self.auth_pass)
            .privacy(self.priv_proto, &self.priv_pass);


        let client = Client::builder(&self.agent_addr, auth)
            .connect()
            .await
            .map_err(|e| format!("Failed to connect to SNMP agent {}: {}", self.agent_addr, e))?;

        let mut results = Vec::new();
        for oid_str in oids {
            let parsed_oid = oid_str.parse().map_err(|e| format!("Invalid OID {}: {}", oid_str, e))?;
            match client.get(&parsed_oid).await {
                Ok(response) => {
                    results.push((oid_str.to_string(), format!("{:?}", response.value)));
                },
                Err(e) => {
                    error!("[snmpv3] GET error for OID {}: {}", oid_str, e);
                }
            }
        }

        Ok(results)
    }
}
