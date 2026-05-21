use std::sync::Arc;
use tokio::sync::RwLock;
use tonic::{Request, Response, Status};
use tracing::{error, info};

use crate::grpc::engine::{
    AnomalyEvent, AnomalyStreamRequest, PolicyUpdateRequest, PolicyUpdateResponse,
    engine_service_server::EngineService,
};
use crate::security::PolicyMatcher;

// [2026-05-16] CNIAP Enterprise - gRPC Server Implementation
// This service handles high-performance telemetry control and anomaly streaming.
// Note: CoA and SSH tasks are managed by the Go Engine per Triad Architecture.

pub struct EngineServiceImpl {
    #[allow(dead_code)]
    policy_matcher: Arc<RwLock<PolicyMatcher>>,
}

impl EngineServiceImpl {
    pub fn new(policy_matcher: Arc<RwLock<PolicyMatcher>>) -> Self {
        Self { policy_matcher }
    }
}

#[tonic::async_trait]
impl EngineService for EngineServiceImpl {
    // [CONTROL] Push new security policies to the engine
    async fn update_policy(
        &self,
        request: Request<PolicyUpdateRequest>,
    ) -> Result<Response<PolicyUpdateResponse>, Status> {
        let req = request.into_inner();
        info!("[grpc] Received policy update request: {}", req.request_id);

        // TODO: Implement actual policy parsing and update in Phase 2

        Ok(Response::new(PolicyUpdateResponse {
            success: true,
            message: "Policy received and queued for application".into(),
            rules_applied: 0,
        }))
    }

    // [DATA] Stream real-time anomaly events to the backend
    type StreamAnomaliesStream =
        tokio_stream::wrappers::ReceiverStream<Result<AnomalyEvent, Status>>;

    // [2026-05-16] engineer@sistem.id
    // CHANGE  : Replaced Self::StreamAnomaliesStream with fully qualified concrete type.
    // REASON  : Resolve compiler error E0223 (ambiguous associated type) inside trait impl block.
    // IMPACT  : gRPC server implementation
    // REF     : none
    async fn stream_anomalies(
        &self,
        _request: Request<AnomalyStreamRequest>,
    ) -> Result<
        Response<tokio_stream::wrappers::ReceiverStream<Result<AnomalyEvent, Status>>>,
        Status,
    > {
        error!("[grpc] stream_anomalies not yet implemented");
        Err(Status::unimplemented("Coming soon in Phase 2"))
    }
}
