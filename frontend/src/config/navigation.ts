import {
    LayoutDashboard,
    Wifi,
    Activity,
    BellRing,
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
    CreditCard,
    Gauge,
    Radar,
    MapPin,
    ChartLine,
    Search,
    Signal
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
        title: "RADIUS Authentication",
        items: [
            {
                name: "RADIUS Dashboard",
                icon: Gauge,
                path: "/radius",
                allowedRoles: ["admin", "engineer", "operator"],
            },
            {
                name: "NAS Inventory",
                icon: Router,
                path: "/radius/nas",
                allowedRoles: ["admin", "engineer"],
            },
            {
                name: "RADIUS Directory",
                icon: Users,
                path: "/radius/users",
                allowedRoles: ["admin", "engineer"],
            },
            {
                name: "RADIUS Profiles",
                icon: ShieldCheck,
                path: "/radius/profiles",
                allowedRoles: ["admin", "engineer"],
            },
            {
                name: "Bandwidth Templates",
                icon: Zap,
                path: "/radius/bandwidth-profiles",
                allowedRoles: ["admin", "engineer"],
            },
            {
                name: "Smart Policy Engine",
                icon: Workflow,
                path: "/policy",
                allowedRoles: ["admin", "engineer"],
            },
            {
                name: "Active Sessions",
                icon: Signal,
                path: "/radius/sessions",
                allowedRoles: ["admin", "engineer", "operator"],
                children: [
                    {
                        name: "Session Explorer",
                        icon: Search,
                        path: "/radius/sessions?view=explorer",
                        allowedRoles: ["admin", "engineer", "operator"],
                    },
                ],
            },
            {
                name: "Accounting Logs",
                icon: Activity,
                path: "/radius/accounting",
                allowedRoles: ["admin", "engineer"],
            },
            {
                name: "Auth Logs",
                icon: ShieldCheck,
                path: "/radius/auth-logs",
                allowedRoles: ["admin", "engineer"],
            },
            {
                name: "Quota Management",
                icon: Gauge,
                path: "/radius/quotas",
                allowedRoles: ["admin", "engineer"],
            },
        ]
    },
    {
        title: "Hotspot & Billing",
        items: [
            {
                name: "Hotspot Dashboard",
                icon: Wifi,
                path: "/hotspot",
                allowedRoles: ["admin", "finance", "operator"],
                children: [
                    {
                        name: "Hotspot Profiles",
                        icon: Users,
                        path: "/hotspot/profiles",
                        allowedRoles: ["admin", "finance", "operator"],
                    },
                    {
                        name: "Internet billing plans",
                        icon: CreditCard,
                        path: "/hotspot/plans/internet",
                        allowedRoles: ["admin", "finance"],
                    },
                ],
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
                name: "Hotspot Devices",
                icon: Monitor,
                path: "/hotspot/devices",
                allowedRoles: ["admin", "engineer"],
            },
        ]
    },
    {
        title: "Network & Automation",
        items: [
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
            {
                name: "Network Discovery",
                icon: Radar,
                path: "/discovery",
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
                name: "IP Address Mgmt",
                icon: MapPin,
                path: "/ipam",
                allowedRoles: ["admin", "engineer"],
            },
            {
                name: "Asset Inventory",
                icon: Server,
                path: "/assets",
                allowedRoles: ["admin", "engineer"],
            },
        ]
    },
    {
        title: "Monitoring & Security",
        items: [
            {
                name: "Real-time Monitoring",
                icon: Activity,
                path: "/monitoring",
                allowedRoles: ["admin", "engineer", "operator"],
            },
            {
                name: "Zabbix Telemetry",
                icon: ChartLine,
                path: "/infrastructure/zabbix",
                allowedRoles: ["admin", "engineer", "operator"],
            },
            {
                name: "Incidents & Alerts",
                icon: BellRing,
                path: "/alerts",
                allowedRoles: ["admin", "engineer", "operator"],
            },
            {
                name: "Security Ops",
                icon: ShieldAlert,
                path: "/security",
                allowedRoles: ["admin", "engineer"],
            },
        ]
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
                name: "Traffic Analysis",
                icon: TrendingUp,
                path: "/traffic",
                allowedRoles: ["admin", "engineer"],
            },
            {
                name: "Router Analytics",
                icon: Activity,
                path: "/monitoring/router-bandwidth",
                allowedRoles: ["admin", "engineer"],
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
                name: "System Reports",
                icon: FileText,
                path: "/analytics/reports",
                allowedRoles: ["admin", "engineer", "viewer"],
            },
        ],
    },
    {
        title: "Platform Administration",
        items: [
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
                name: "Access Control",
                icon: Lock,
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
                name: "Academic Mgmt",
                icon: GraduationCap,
                path: "/academic",
                allowedRoles: ["admin", "engineer"],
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
                name: "Infrastructure Tools",
                icon: Monitor,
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
