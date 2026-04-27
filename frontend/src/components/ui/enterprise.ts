/**
 * CNIAP Enterprise UI Components
 * Design System Core Exports
 *
 * Components following:
 * - State-First Design
 * - Progressive Disclosure
 * - Contextual Awareness
 * - Operator Safety
 */

// Core Status Components
export {
    FeatureStatusBadge,
    FeatureStatusBanner,
    FeatureStatusIndicator,
    IntegrationStatus,
    type FeatureStatus,
    type IntegrationConnectionStatus,
} from "@/components/features/monitoring/FeatureStatusIndicator";
export { SeverityBadge, type Severity } from "./SeverityBadge";
export { StatusBadge, type StatusVariant } from "./StatusBadge";
export { HealthBadge, SystemHealthIndicator, type SystemHealth } from "./SystemHealthIndicator";

// Policy Components
export {
    PolicyChip,
    PolicyEffectBadge,
    PolicyStatusBadge,
    type PolicyEffect,
    type PolicyScope,
    type PolicyStatus,
} from "./PolicyChip";

// Action & Confirmation
export { ConfirmActionModal, type ActionSeverity } from "./ConfirmActionModal";

// Timeline & Events
export {
    TimelineEventItem,
    UnifiedTimeline,
    type EventCategory,
    type EventSeverity,
} from "./TimelineEvent";

// Audit Trail
export {
    AuditTrailViewer,
    type AuditActionType,
    type AuditSeverity,
} from "@/components/features/monitoring/AuditTrailViewer";

// Global Context
export { GlobalContextBar } from "@/components/layout/GlobalContextBar";

// Layout Components
export { EmptyState, type EmptyStateType } from "./EmptyState";
export { PageContainer } from "./PageContainer";
export { PageHeader } from "../layout/PageHeader";
