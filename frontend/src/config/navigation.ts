import {
    LayoutDashboard,
    Wifi,
    Activity,
    BellRing,
    Share2,
    ShieldAlert,
    Users,
    Router,
    ShieldCheck,
    Package,
    Ticket,
    BarChart3,
    Sparkles,
    Workflow,
    Monitor,
    UserCog,
    User,
    Settings2,
    Lock,
    FileText,
    Globe,
    Key,
    Zap,
    Tv,
    Map,
    TrendingUp,
    Briefcase,
    ClipboardList,
    Server,
    GraduationCap,
    CreditCard
} from "lucide-react";
import type { LucideIcon } from "lucide-react";

export interface NavItem {
    name: string;
    icon: LucideIcon;
    path: string;
    allowedRoles: string[]; // "*" means all
    featureFlag?: string;
    children?: NavItem[];
    isExternal?: boolean;
}

export interface NavSection {
    title: string | null; // null for top-level root items
    items: NavItem[];
}

export const NAVIGATION_CONFIG: NavSection[] = [
    {
        title: null,
        items: [
            {
                name: "Operations Dashboard",
                icon: LayoutDashboard,
                path: "/dashboard",
                allowedRoles: ["*"],
            },
        ],
    },
    {
        title: "Active Operations",
        items: [
            {
                name: "Real-time Monitoring",
                icon: Activity,
                path: "/monitoring",
                allowedRoles: ["admin", "engineer", "operator"],
            },
            {
                name: "Router Analytics",
                icon: Activity,
                path: "/monitoring/router-bandwidth",
                allowedRoles: ["admin", "engineer"],
            },
            {
                name: "Zabbix Monitoring",
                icon: Zap,
                path: "/zabbix",
                allowedRoles: ["admin", "engineer", "operator"],
            },
            {
                name: "NOC Center",
                icon: Tv,
                path: "/noc",
                allowedRoles: ["admin", "engineer", "operator"],
                children: [
                    {
                        name: "Wallboard",
                        icon: Monitor,
                        path: "/noc/wallboard",
                        allowedRoles: ["admin", "engineer", "operator"],
                    },
                ],
            },
            {
                name: "Network Discovery",
                icon: Share2,
                path: "/discovery",
                allowedRoles: ["admin", "engineer"],
            },
            {
                name: "Active Sessions",
                icon: Wifi,
                path: "/sessions",
                allowedRoles: ["admin", "engineer", "operator"],
                children: [
                    {
                        name: "Session Dashboard",
                        icon: Activity,
                        path: "/dashboard/sessions",
                        allowedRoles: ["admin", "engineer", "operator"],
                    },
                ],
            },
            {
                name: "Incidents & Alerts",
                icon: BellRing,
                path: "/alerts",
                allowedRoles: ["admin", "engineer", "operator"],
            },
            {
                name: "Network Map",
                icon: Map,
                path: "/network-map",
                allowedRoles: ["admin", "engineer"],
            },
            {
                name: "Network Topology",
                icon: Workflow,
                path: "/topology",
                allowedRoles: ["admin", "engineer"],
            },
        ],
    },
    {
        title: "Intelligence & Analytics",
        items: [
            {
                name: "AI Insights",
                icon: Sparkles,
                path: "/ai",
                allowedRoles: ["admin", "engineer"],
                featureFlag: "ai.recommendations",
            },
            {
                name: "Executive Dashboard",
                icon: Briefcase,
                path: "/executive",
                allowedRoles: ["admin", "engineer", "viewer"],
            },
            {
                name: "Network Business",
                icon: BarChart3,
                path: "/analytics",
                allowedRoles: ["admin", "engineer", "viewer"],
                children: [
                    {
                        name: "Traffic Flows",
                        icon: TrendingUp,
                        path: "/analytics/flows",
                        allowedRoles: ["admin", "engineer", "viewer"],
                    },
                ],
            },
            {
                name: "Traffic Analysis",
                icon: TrendingUp,
                path: "/traffic",
                allowedRoles: ["admin", "engineer"],
            },
            {
                name: "System Reports",
                icon: FileText,
                path: "/analytics/reports",
                allowedRoles: ["admin", "engineer", "viewer"],
            },
        ],
    },
    {
        title: "Security & Management",
        items: [
            {
                name: "Security Ops",
                icon: ShieldAlert,
                path: "/security",
                allowedRoles: ["admin", "engineer"],
            },
            {
                name: "Asset Inventory",
                icon: Server,
                path: "/assets",
                allowedRoles: ["admin", "engineer"],
            },
            {
                name: "NAS Infrastructure",
                icon: Router,
                path: "/nas",
                allowedRoles: ["admin", "engineer"],
            },
            {
                name: "Identity Protocol",
                icon: Users,
                path: "/radius-users",
                allowedRoles: ["admin", "engineer"],
            },
            {
                name: "RADIUS Dashboard",
                icon: Activity,
                path: "/radius-dashboard",
                allowedRoles: ["admin", "engineer", "operator"],
            },
            {
                name: "RADIUS Profiles",
                icon: ShieldCheck,
                path: "/radius-profiles",
                allowedRoles: ["admin", "engineer"],
            },
            {
                name: "Policy Framework",
                icon: ShieldCheck,
                path: "/policy",
                allowedRoles: ["admin", "engineer"],
            },
            {
                name: "Device Access",
                icon: Key,
                path: "/infrastructure/device-access",
                allowedRoles: ["admin", "engineer"],
            },
        ],
    },
    {
        title: "Service Provisioning",
        items: [
            {
                name: "IP Address Mgmt",
                icon: Globe,
                path: "/ipam",
                allowedRoles: ["admin", "engineer"],
            },
            {
                name: "Provisioning (ZTP)",
                icon: Package,
                path: "/automation",
                allowedRoles: ["admin", "engineer"],
                children: [
                    {
                        name: "ZTP Profiles",
                        icon: Package,
                        path: "/automation/ztp",
                        allowedRoles: ["admin", "engineer"],
                    },
                    {
                        name: "Templates",
                        icon: FileText,
                        path: "/automation/templates",
                        allowedRoles: ["admin", "engineer"],
                    },
                    {
                        name: "Compliance",
                        icon: ShieldCheck,
                        path: "/automation/compliance",
                        allowedRoles: ["admin", "engineer"],
                    },
                    {
                        name: "Ansible",
                        icon: Workflow,
                        path: "/automation/ansible",
                        allowedRoles: ["admin", "engineer"],
                    },
                ],
            },
            {
                name: "Hotspot Overview",
                icon: Ticket,
                path: "/hotspot",
                allowedRoles: ["admin", "finance", "operator"],
                children: [
                    {
                        name: "Hotspot Profiles",
                        icon: Users,
                        path: "/profiles",
                        allowedRoles: ["admin", "finance", "operator"],
                    },
                ],
            },
            {
                name: "Billing Plans",
                icon: CreditCard,
                path: "/plans",
                allowedRoles: ["admin", "finance"],
            },
            {
                name: "Hotspot Plans",
                icon: Ticket,
                path: "/hotspot/plans",
                allowedRoles: ["admin", "finance"],
            },
            {
                name: "Access Vouchers",
                icon: Ticket,
                path: "/hotspot/vouchers",
                allowedRoles: ["admin", "finance", "operator"],
            },
            {
                name: "Hotspot Sessions",
                icon: Activity,
                path: "/hotspot/sessions",
                allowedRoles: ["admin", "engineer", "operator"],
            },
            {
                name: "Academic Mgmt",
                icon: GraduationCap,
                path: "/academic",
                allowedRoles: ["admin", "engineer"],
            },
        ],
    },
    {
        title: "Platform Administration",
        items: [
            {
                name: "Infrastructure Tools",
                icon: Monitor, // Using Monitor to represent the tools hub
                path: "/infrastructure/tools",
                allowedRoles: ["admin", "engineer"],
                children: [
                    {
                        name: "Infrastructure Overview",
                        icon: Server,
                        path: "/infrastructure",
                        allowedRoles: ["admin", "engineer"],
                    },
                    {
                        name: "Infrastructure Zabbix",
                        icon: Zap,
                        path: "/infrastructure/zabbix",
                        allowedRoles: ["admin", "engineer"],
                    },
                ],
            },
            {
                name: "Audit Logs",
                icon: ClipboardList,
                path: "/audit",
                allowedRoles: ["admin", "engineer"],
            },
            {
                name: "Access Control",
                icon: Lock,
                path: "/credentials",
                allowedRoles: ["admin"],
            },
            {
                name: "Admin Directory",
                icon: UserCog,
                path: "/users",
                allowedRoles: ["admin"],
                children: [
                    {
                        name: "Bulk Import",
                        icon: Users,
                        path: "/users/import",
                        allowedRoles: ["admin"],
                    },
                ],
            },
            {
                name: "System Settings",
                icon: Settings2,
                path: "/settings",
                allowedRoles: ["*"],
                children: [
                    {
                        name: "General",
                        icon: Settings2,
                        path: "/settings/general",
                        allowedRoles: ["admin"],
                    },
                    {
                        name: "System",
                        icon: Server,
                        path: "/settings/system",
                        allowedRoles: ["admin"],
                    },
                    {
                        name: "Portal",
                        icon: Globe,
                        path: "/settings/portal",
                        allowedRoles: ["admin"],
                    },
                    {
                        name: "Features",
                        icon: Sparkles,
                        path: "/settings/features",
                        allowedRoles: ["admin"],
                    },
                    {
                        name: "Sessions",
                        icon: Activity,
                        path: "/settings/sessions",
                        allowedRoles: ["*"],
                    },
                    {
                        name: "Password",
                        icon: Lock,
                        path: "/settings/password",
                        allowedRoles: ["*"],
                    },
                    {
                        name: "My Profile",
                        icon: User,
                        path: "/profile",
                        allowedRoles: ["*"],
                    },
                ],
            },
        ],
    },
];
