/**
 * @cniap/ui - Main Package Entry
 * Enterprise-grade UI components with built-in security
 * 
 * @package @cniap/ui
 * @version 1.0.0
 * @security OWASP ASVS L2 Compliant
 */

// =============================================================================
// PRIMITIVES (Secure UI Components)
// =============================================================================

export {
    // Core
    Button,
    buttonVariants,
    type ButtonProps,

    Input,
    type InputProps,

    Modal,
    ModalBody,
    ModalFooter,
    type ModalProps,

    Select,
    type SelectProps,
    type SelectOption,

    Tooltip,
    TooltipProvider,
    type TooltipProps,

    // Extended
    Tabs,
    TabList,
    Tab,
    TabPanel,
    type TabsProps,
    type TabProps,
    type TabPanelProps,

    Card,
    CardHeader,
    CardContent,
    CardFooter,
    cardVariants,
    type CardProps,
    type CardHeaderProps,

    Progress,
    CircularProgress,
    type ProgressProps,
    type CircularProgressProps,

    Badge,
    StatusBadge,
    badgeVariants,
    type BadgeProps,
    type StatusBadgeProps,
} from './primitives';

// =============================================================================
// PATTERNS (Composite Components)
// =============================================================================

export {
    FormField,
    FormSection,
    FormActions,
    type FormFieldProps,
    type FormSectionProps,
    type FormActionsProps,
} from './patterns';

// =============================================================================
// HOOKS (State & Auth Management)
// =============================================================================

export {
    // Auth (Zero Trust)
    useAuth,
    createAuthContextValue,
    AuthContext,
    ROLE_PERMISSIONS,
    type Permission,
    type Role,
    type AuthUser,
    type AuthState,

    // CSRF Protection
    useCsrf,
    secureFetch,
    CSRF_HEADER_NAME,
    CSRF_COOKIE_NAME,
} from './hooks';

// =============================================================================
// UTILS (Security Utilities)
// =============================================================================

export {
    // XSS Prevention
    escapeHtml,
    escapeAttribute,
    sanitizeUrl,

    // Input Validation
    validateInput,
    type ValidationResult,
    PATTERNS,

    // Security Helpers
    isSecureContext,
    securityWarning,
    getCspNonce,
} from './utils';
