/**
 * @cniap/ui - Hooks Index
 * Central export for all hooks
 */

export {
    useAuth,
    createAuthContextValue,
    AuthContext,
    ROLE_PERMISSIONS,
    type Permission,
    type Role,
    type AuthUser,
    type AuthState
} from './useAuth';

export {
    useCsrf,
    secureFetch,
    CSRF_HEADER_NAME,
    CSRF_COOKIE_NAME
} from './useCsrf';
