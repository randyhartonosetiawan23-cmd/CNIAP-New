/**
 * @cniap/ui - useAuth Hook
 * Zero Trust Authorization at Component Level
 * 
 * @security OWASP-A01:2021 Broken Access Control Prevention
 */

'use client';

import { createContext, useContext } from 'react';

// =============================================================================
// TYPES
// =============================================================================

export type Permission =
    // Dashboard
    | 'dashboard:view'
    | 'dashboard:edit'
    | 'dashboard:admin'
    // Users
    | 'users:view'
    | 'users:create'
    | 'users:edit'
    | 'users:delete'
    // RADIUS
    | 'radius:view'
    | 'radius:manage'
    | 'radius:admin'
    // Policy
    | 'policy:view'
    | 'policy:create'
    | 'policy:edit'
    | 'policy:delete'
    // IPAM
    | 'ipam:view'
    | 'ipam:manage'
    // Devices
    | 'devices:view'
    | 'devices:manage'
    // Hotspot
    | 'hotspot:view'
    | 'hotspot:manage'
    // Analytics
    | 'analytics:view'
    | 'analytics:export'
    // Audit
    | 'audit:view'
    // Admin
    | 'admin:system'
    | 'admin:super';

export type Role = 'viewer' | 'operator' | 'admin' | 'super_admin';

export interface AuthUser {
    id: string;
    username: string;
    email: string;
    role: Role;
    permissions: Permission[];
    scope?: {
        type: 'global' | 'site' | 'building';
        ids?: string[];
    };
}

export interface AuthState {
    user: AuthUser | null;
    isAuthenticated: boolean;
    isLoading: boolean;
    error: string | null;
}

// =============================================================================
// ROLE → PERMISSION MAPPING (Zero Trust Default Deny)
// =============================================================================

const ROLE_PERMISSIONS: Record<Role, Permission[]> = {
    viewer: [
        'dashboard:view',
        'users:view',
        'radius:view',
        'policy:view',
        'ipam:view',
        'devices:view',
        'hotspot:view',
        'analytics:view',
    ],
    operator: [
        'dashboard:view',
        'dashboard:edit',
        'users:view',
        'radius:view',
        'radius:manage',
        'policy:view',
        'ipam:view',
        'ipam:manage',
        'devices:view',
        'devices:manage',
        'hotspot:view',
        'hotspot:manage',
        'analytics:view',
        'analytics:export',
        'audit:view',
    ],
    admin: [
        'dashboard:view',
        'dashboard:edit',
        'dashboard:admin',
        'users:view',
        'users:create',
        'users:edit',
        'radius:view',
        'radius:manage',
        'radius:admin',
        'policy:view',
        'policy:create',
        'policy:edit',
        'ipam:view',
        'ipam:manage',
        'devices:view',
        'devices:manage',
        'hotspot:view',
        'hotspot:manage',
        'analytics:view',
        'analytics:export',
        'audit:view',
        'admin:system',
    ],
    super_admin: [
        'dashboard:view',
        'dashboard:edit',
        'dashboard:admin',
        'users:view',
        'users:create',
        'users:edit',
        'users:delete',
        'radius:view',
        'radius:manage',
        'radius:admin',
        'policy:view',
        'policy:create',
        'policy:edit',
        'policy:delete',
        'ipam:view',
        'ipam:manage',
        'devices:view',
        'devices:manage',
        'hotspot:view',
        'hotspot:manage',
        'analytics:view',
        'analytics:export',
        'audit:view',
        'admin:system',
        'admin:super',
    ],
};

// =============================================================================
// CONTEXT
// =============================================================================

interface AuthContextValue extends AuthState {
    hasPermission: (permission: Permission) => boolean;
    hasAnyPermission: (permissions: Permission[]) => boolean;
    hasAllPermissions: (permissions: Permission[]) => boolean;
    hasRole: (role: Role) => boolean;
    hasMinRole: (minRole: Role) => boolean;
    canAccessScope: (scopeType: string, scopeId?: string) => boolean;
}

const AuthContext = createContext<AuthContextValue | null>(null);

// =============================================================================
// HOOK
// =============================================================================

export function useAuth(): AuthContextValue {
    const context = useContext(AuthContext);

    if (!context) {
        // Return safe defaults (Zero Trust = deny all)
        return {
            user: null,
            isAuthenticated: false,
            isLoading: true,
            error: null,
            hasPermission: () => false,
            hasAnyPermission: () => false,
            hasAllPermissions: () => false,
            hasRole: () => false,
            hasMinRole: () => false,
            canAccessScope: () => false,
        };
    }

    return context;
}

// =============================================================================
// PROVIDER UTILITIES
// =============================================================================

export function createAuthContextValue(state: AuthState): AuthContextValue {
    const { user } = state;

    const roleHierarchy: Role[] = ['viewer', 'operator', 'admin', 'super_admin'];

    const hasPermission = (permission: Permission): boolean => {
        if (!user) return false;

        // Explicit permissions take precedence
        if (user.permissions.includes(permission)) return true;

        // Fall back to role-based permissions
        const rolePerms = ROLE_PERMISSIONS[user.role] ?? [];
        return rolePerms.includes(permission);
    };

    const hasAnyPermission = (permissions: Permission[]): boolean => {
        return permissions.some(hasPermission);
    };

    const hasAllPermissions = (permissions: Permission[]): boolean => {
        return permissions.every(hasPermission);
    };

    const hasRole = (role: Role): boolean => {
        if (!user) return false;
        return user.role === role;
    };

    const hasMinRole = (minRole: Role): boolean => {
        if (!user) return false;
        const userIndex = roleHierarchy.indexOf(user.role);
        const minIndex = roleHierarchy.indexOf(minRole);
        return userIndex >= minIndex;
    };

    const canAccessScope = (scopeType: string, scopeId?: string): boolean => {
        if (!user) return false;

        // Super admins can access everything
        if (user.role === 'super_admin') return true;

        // Global scope = unrestricted user
        if (!user.scope || user.scope.type === 'global') return true;

        // Check scope hierarchy
        const scopeHierarchy = ['global', 'site', 'building'];
        const userScopeIndex = scopeHierarchy.indexOf(user.scope.type);
        const requestedScopeIndex = scopeHierarchy.indexOf(scopeType);

        // User cannot access higher scope than their own
        if (requestedScopeIndex < userScopeIndex) return false;

        // If specific IDs are required, check membership
        if (scopeId && user.scope.ids && user.scope.ids.length > 0) {
            return user.scope.ids.includes(scopeId);
        }

        return true;
    };

    return {
        ...state,
        hasPermission,
        hasAnyPermission,
        hasAllPermissions,
        hasRole,
        hasMinRole,
        canAccessScope,
    };
}

export { AuthContext, ROLE_PERMISSIONS };
