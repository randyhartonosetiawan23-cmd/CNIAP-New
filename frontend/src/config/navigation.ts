// [2026-05-19] randyhartonosetiawan23@mhs.politala.ac.id
// CHANGE  : Removed the deprecated Portal menu from the sidebar under System Settings.
// REASON  : User requirement to permanently delete the redundant portal editor page.
// IMPACT  : Admin sidebar navigation.
// REF     : none

// [2026-05-25] engineer@sistem.id
// CHANGE  : Reorganized sidebar navigation around enterprise NOC/Admin operational workflows and added shared navigation helpers.
// REASON  : Reduce navigation scanning cost, keep route/RBAC/feature visibility in one source of truth, and support lighter sidebar rendering.
// IMPACT  : Sidebar grouping, command menu navigation, route active-state calculation.
// REF     : SIDEBAR-ENTERPRISE-NOC-2026-05-25

// [2026-07-05] Antigravity
// CHANGE  : Remove unused Map and SignalStrength icon imports.
// REASON  : Adhere to strict zero-warning linting standards.
// IMPACT  : Clean configuration compile.
// REF     : LINT-CLEANUP

// [DATE: 2026-09-16] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Add the registered router-bandwidth workspace to telemetry navigation.
// REASON  : The specialized monitoring page had no discoverable in-app entry point.
// IMPACT  : Sidebar and command-menu visibility for admin, engineer, and operator roles.
// REF     : UI-AUDIT-PAGE-POLISH-2026-09-16

// [DATE: 2026-09-16] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Expose the feature-gated Network Map workspace in Network navigation.
// REASON  : The active registered route had no discoverable application entry point.
// IMPACT  : Sidebar and command-menu visibility for authorized engineering roles.
// REF     : UI-AUDIT-ORPHAN-ROUTES-2026-09-16

import {
    Security,
    Network_2,
    UserMultiple,
    ConnectionTwoWay,
    Activity,
    DocumentView,
    Time,
    SettingsAdjust,
    Ticket,
    ChartLine,
    Mobile,
    Network_4,
    Apps,
    InventoryManagement,
    Location,
    DataBase,
    Idea,
    Portfolio,
    ConnectionReceive,
    ReportData,
    UserAvatar,
    Identification,
    Key,
    Education,
    Terminal,
    Settings,
    Layers,
    Unlocked,
    Screen,
    TaskComplete,
    Chip,
    Script,
    Map
} from "@/lib/icons/carbon";

export interface NavItem {
    name: string;
    icon: React.ElementType;
    path: string;
    allowedRoles: string[]; // "*" means all
    featureFlag?: string;
    children?: NavItem[];
    isExternal?: boolean;
}

export interface NavSection {
    title: string | null;
    items: NavItem[];
}

export interface NavigationCommandItem {
    item: NavItem;
    sectionTitle: string | null;
    keywords: string[];
}

export interface NavigationSearchParams {
    get(name: string): string | null;
}

const ROOT_EXACT_PATHS = new Set([
    "/radius",
    "/dashboard",
    "/billing",
    "/infrastructure",
    "/monitoring",
    "/analytics",
    "/settings",
    "/profile",
]);

export const normalizePath = (path: string) => path.replace(/\/+$/, "") || "/";

export function pathMatchesNav(
    navPath: string,
    pathname: string,
    searchParams: NavigationSearchParams
): boolean {
    const [rawBase, query] = navPath.split("?");
    const base = normalizePath(rawBase);
    const normalizedPathname = normalizePath(pathname);

    if (ROOT_EXACT_PATHS.has(base)) {
        if (normalizedPathname !== base) return false;
    } else if (normalizedPathname !== base && !normalizedPathname.startsWith(`${base}/`)) {
        return false;
    }

    if (!query) return true;

    const expected = new URLSearchParams(query);
    for (const [key, value] of expected.entries()) {
        if (searchParams.get(key) !== value) return false;
    }

    return true;
}

export function navItemIsActive(
    item: NavItem,
    pathname: string,
    searchParams: NavigationSearchParams
): boolean {
    return (
        pathMatchesNav(item.path, pathname, searchParams) ||
        (item.children?.some((child) => navItemIsActive(child, pathname, searchParams)) ?? false)
    );
}

export interface NavigationUser {
    is_superuser?: boolean;
    role_slug?: string | null;
    role?: string | null;
    role_name?: string | null;
}

// ============================================================
// 🔴 CRITICAL CHANGE — MANDATORY REVIEW BEFORE MERGE/DEPLOY
// ============================================================
// [DATE: 2026-09-16] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE      : Preserve finance role resolution for billing navigation.
// REASON      : Billing items already allow the finance role, but the resolver downgraded finance users to viewer or operator and hid authorized workspaces.
// RISK        : Client-side navigation visibility can be incorrect if role aliases are mapped incorrectly; backend authorization remains authoritative.
// MITIGATION  : Map only explicit finance/billing role aliases and keep the default fail-closed viewer role.
// TESTING     : Added finance slug and role-name regression tests.
// APPROVAL    : Pending repository review.
// REF         : NAVIGATION-FINANCE-ROLE-2026-09-16
// ============================================================
// 2026-07-05 / Add resolveNavigationRole helper / Map database roles/superusers correctly to navigation allowedRoles keys / Fixes missing NAS/Settings modules / none
export function resolveNavigationRole(user: NavigationUser | null | undefined): string {
    if (!user) return "viewer";
    if (user.is_superuser) return "admin";

    const roleSlug = (user.role_slug || user.role || "").trim().toLowerCase();
    if (roleSlug === "super_admin" || roleSlug === "admin") {
        return "admin";
    }
    if (roleSlug === "finance" || roleSlug === "financial" || roleSlug === "billing") {
        return "finance";
    }
    if (roleSlug === "net_ops") {
        return "operator";
    }
    if (roleSlug === "helpdesk") {
        return "operator";
    }
    if (roleSlug === "auditor") {
        return "viewer";
    }
    if (roleSlug === "viewer") {
        return "viewer";
    }

    const name = (user.role_name || "").toLowerCase();
    if (name.includes("super") || name.includes("administrator") || name.includes("admin")) {
        return "admin";
    }
    if (name.includes("engineer")) {
        return "engineer";
    }
    if (name.includes("finance") || name.includes("financial") || name.includes("billing")) {
        return "finance";
    }
    if (name.includes("operator") || name.includes("operations") || name.includes("helpdesk")) {
        return "operator";
    }
    return "viewer";
}

const OPERATIONAL_ROUTE_PERMISSIONS: Record<string, string> = {
    '/radius': 'radius:read', '/radius/nas': 'radius:read', '/radius/sessions': 'radius:read',
    '/radius/users': 'radius:read', '/radius/guests': 'radius:read', '/radius/profiles': 'radius:read',
    '/policy': 'policy:read', '/monitoring/router-bandwidth': 'monitoring:read',
};

function hasAccess(item: NavItem, userRole: string, hasPermission?: (permission: string) => boolean): boolean {
    const permission = OPERATIONAL_ROUTE_PERMISSIONS[item.path];
    if (permission && hasPermission) return hasPermission(permission);
    return item.allowedRoles.includes("*") || item.allowedRoles.includes(userRole);
}

export function filterNavigationSections(
    sections: NavSection[],
    userRole: string,
    isFeatureEnabled: (featureFlag: string) => boolean,
    hasPermission?: (permission: string) => boolean,
): NavSection[] {
    const filterItem = (item: NavItem): NavItem | null => {
        if (!hasAccess(item, userRole, hasPermission)) return null;
        if (item.featureFlag && !isFeatureEnabled(item.featureFlag)) return null;

        const children = item.children
            ?.map(filterItem)
            .filter((child): child is NavItem => child !== null);

        return children ? { ...item, children } : item;
    };

    return sections
        .map((section) => ({
            ...section,
            items: section.items
                .map(filterItem)
                .filter((item): item is NavItem => item !== null),
        }))
        .filter((section) => section.items.length > 0);
}

export function flattenNavigationCommands(sections: NavSection[]): NavigationCommandItem[] {
    const seenPaths = new Set<string>();
    const commands: NavigationCommandItem[] = [];

    const collect = (item: NavItem, sectionTitle: string | null) => {
        if (!seenPaths.has(item.path)) {
            seenPaths.add(item.path);
            commands.push({
                item,
                sectionTitle,
                keywords: [
                    item.name,
                    item.path,
                    sectionTitle ?? "",
                    ...item.name.split(/\s+/),
                ].filter(Boolean),
            });
        }

        item.children?.forEach((child) => collect(child, sectionTitle));
    };

    sections.forEach((section) => {
        section.items.forEach((item) => collect(item, section.title));
    });

    return commands;
}

export const NAVIGATION_CONFIG: NavSection[] = [
    {
        title: "Access & Identity",
        items: [
            {
                name: "RADIUS Dashboard",
                icon: Security,
                path: "/radius",
                allowedRoles: ["admin", "engineer", "operator"],
            },
            {
                name: "NAS Inventory",
                icon: Network_2,
                path: "/radius/nas",
                allowedRoles: ["admin", "engineer"],
            },
            {
                name: "Session Center",
                icon: ConnectionTwoWay,
                path: "/radius/sessions",
                allowedRoles: ["admin", "engineer", "operator"],
            },
            {
                name: "User Directory",
                icon: UserMultiple,
                path: "/radius/users",
                allowedRoles: ["admin", "engineer"],
            },
            {
                name: "Guest Accounts",
                icon: Mobile,
                path: "/radius/guests",
                allowedRoles: ["admin", "engineer"],
            },
            {
                name: "RADIUS Profiles",
                icon: Layers,
                path: "/radius/profiles",
                allowedRoles: ["admin", "engineer"],
            },
            {
                name: "Policy Engine",
                icon: Idea,
                path: "/policy",
                allowedRoles: ["admin", "engineer"],
            },
        ],
    },
    {
        title: "Network",
        items: [
            {
                name: "Asset Inventory",
                icon: DataBase,
                path: "/assets",
                allowedRoles: ["admin", "engineer"],
            },
            {
                name: "Topology",
                icon: Network_4,
                path: "/topology",
                allowedRoles: ["admin", "engineer"],
            },
            {
                name: "Network Map",
                icon: Map,
                path: "/network-map",
                allowedRoles: ["admin", "engineer"],
                featureFlag: "ui.geo_map",
            },
            {
                name: "Discovery",
                icon: Apps,
                path: "/discovery",
                allowedRoles: ["admin", "engineer"],
            },
            {
                name: "IP Address Mgmt",
                icon: Location,
                path: "/ipam",
                allowedRoles: ["admin", "engineer"],
            },
            {
                name: "Provisioning",
                icon: InventoryManagement,
                path: "/automation",
                allowedRoles: ["admin", "engineer"],
                children: [
                    {
                        name: "ZTP Profiles",
                        icon: DocumentView,
                        path: "/automation/ztp",
                        allowedRoles: ["admin", "engineer"],
                    },
                    {
                        name: "Templates",
                        icon: Script,
                        path: "/automation/templates",
                        allowedRoles: ["admin", "engineer"],
                    },
                    {
                        name: "Compliance",
                        icon: TaskComplete,
                        path: "/automation/compliance",
                        allowedRoles: ["admin", "engineer"],
                    },
                    {
                        name: "Ansible",
                        icon: SettingsAdjust,
                        path: "/automation/ansible",
                        allowedRoles: ["admin", "engineer"],
                    },
                ],
            },
        ],
    },
    {
        title: "Telemetry & Analytics",
        items: [
            {
                name: "Zabbix Telemetry",
                icon: Activity,
                path: "/infrastructure/zabbix",
                allowedRoles: ["admin", "engineer", "operator"],
            },
            {
                name: "Router Bandwidth",
                icon: ConnectionReceive,
                path: "/monitoring/router-bandwidth",
                allowedRoles: ["admin", "engineer", "operator"],
            },
            {
                name: "Traffic Analysis",
                icon: ChartLine,
                path: "/traffic",
                allowedRoles: ["admin", "engineer"],
            },
            {
                name: "Analytics",
                icon: ReportData,
                path: "/analytics",
                allowedRoles: ["admin", "engineer", "viewer"],
                children: [
                    {
                        name: "Traffic Flows",
                        icon: ConnectionReceive,
                        path: "/analytics/flows",
                        allowedRoles: ["admin", "engineer", "viewer"],
                    },
                    {
                        name: "System Reports",
                        icon: ReportData,
                        path: "/analytics/reports",
                        allowedRoles: ["admin", "engineer", "viewer"],
                    },
                ],
            },
            {
                name: "Executive Dashboard",
                icon: Portfolio,
                path: "/executive",
                allowedRoles: ["admin", "engineer", "viewer"],
            },
            {
                name: "AI Insights",
                icon: Idea,
                path: "/ai",
                allowedRoles: ["admin", "engineer"],
                featureFlag: "ai.recommendations",
            },
        ],
    },
    {
        title: "Business",
        items: [
            {
                name: "Billing Dashboard",
                icon: ReportData,
                path: "/billing",
                allowedRoles: ["admin", "finance", "operator"],
            },
            {
                name: "Voucher Hub",
                icon: Ticket,
                path: "/billing/vouchers",
                allowedRoles: ["admin", "finance", "operator"],
            },
            {
                name: "Internet Subscriptions",
                icon: SettingsAdjust,
                path: "/billing/plans/internet",
                allowedRoles: ["admin", "finance"],
            },
            {
                name: "Academic Mgmt",
                icon: Education,
                path: "/academic",
                allowedRoles: ["admin", "engineer"],
            },
        ],
    },
    {
        title: "Administration",
        items: [
            {
                name: "User Management",
                icon: UserAvatar,
                path: "/users",
                allowedRoles: ["admin"],
            },
            {
                name: "Access Control",
                icon: Identification,
                path: "/credentials",
                allowedRoles: ["admin"],
            },
            {
                name: "Device Access",
                icon: Key,
                path: "/infrastructure/device-access",
                allowedRoles: ["admin", "engineer"],
            },
            {
                name: "Security Ops",
                icon: Security,
                path: "/security",
                allowedRoles: ["admin", "engineer"],
            },
            {
                name: "Infrastructure Tools",
                icon: Terminal,
                path: "/infrastructure/tools",
                allowedRoles: ["admin", "engineer"],
                children: [
                    {
                        name: "Infrastructure Overview",
                        icon: Screen,
                        path: "/infrastructure",
                        allowedRoles: ["admin", "engineer"],
                    },
                    {
                        name: "System Status",
                        icon: Activity,
                        path: "/infrastructure/status",
                        allowedRoles: ["admin", "engineer"],
                    },
                ],
            },
            {
                name: "Audit Logs",
                icon: DocumentView,
                path: "/audit",
                allowedRoles: ["admin", "engineer"],
            },
            {
                name: "System Settings",
                icon: Settings,
                path: "/settings",
                allowedRoles: ["*"],
                children: [
                    {
                        name: "General",
                        icon: SettingsAdjust,
                        path: "/settings/general",
                        allowedRoles: ["admin"],
                    },
                    {
                        name: "System",
                        icon: Chip,
                        path: "/settings/system",
                        allowedRoles: ["admin"],
                    },
                    {
                        name: "Features",
                        icon: Layers,
                        path: "/settings/features",
                        allowedRoles: ["admin"],
                    },
                    {
                        name: "Sessions",
                        icon: Time,
                        path: "/settings/sessions",
                        allowedRoles: ["*"],
                    },
                    {
                        name: "Password",
                        icon: Unlocked,
                        path: "/settings/password",
                        allowedRoles: ["*"],
                    },
                    {
                        name: "My Profile",
                        icon: UserAvatar,
                        path: "/profile",
                        allowedRoles: ["*"],
                    },
                ],
            },
        ],
    },
];
