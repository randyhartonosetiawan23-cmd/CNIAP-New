// Integration Test: Policy Enforcement
// Goal: Verify that a "Decision" correctly translates to a "Packet Action"

#[cfg(test)]
mod tests {
    // Enum representing possible actions on the packet
    #[derive(Debug, PartialEq)]
    enum PacketAction {
        Forward,
        Drop,
        Modify,
    }

    struct PolicyDecision {
        action_name: String,
    }

    struct EnforcementEngine;

    impl EnforcementEngine {
        fn enforce(decision: &PolicyDecision) -> PacketAction {
            match decision.action_name.as_str() {
                "ALLOW" => PacketAction::Forward,
                "BLOCK" => PacketAction::Drop,
                "QOS_TAG" => PacketAction::Modify,
                _ => PacketAction::Forward, // Default open
            }
        }
    }

    #[test]
    fn test_enforce_allow() {
        let decision = PolicyDecision {
            action_name: "ALLOW".to_string(),
        };
        let action = EnforcementEngine::enforce(&decision);
        assert_eq!(action, PacketAction::Forward, "ALLOW should Forward packet");
    }

    #[test]
    fn test_enforce_block() {
        let decision = PolicyDecision {
            action_name: "BLOCK".to_string(),
        };
        let action = EnforcementEngine::enforce(&decision);
        assert_eq!(action, PacketAction::Drop, "BLOCK should Drop packet");
    }

    #[test]
    fn test_enforce_unknown_default() {
        let decision = PolicyDecision {
            action_name: "UNKNOWN".to_string(),
        };
        let action = EnforcementEngine::enforce(&decision);
        assert_eq!(
            action,
            PacketAction::Forward,
            "Unknown action should default to Forward (Fail Open)"
        );
    }
}
