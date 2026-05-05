import {
    LayoutDashboard,
    Gauge,
    Router,
    Users,
    Shield,
    Zap,
    Cpu,
    Signal,
    Search,
    FileText,
    Fingerprint,
    PieChart,
    Wifi,
    CreditCard,
    Tag,
    Ticket,
    Activity,
    Smartphone,
    Map,
    Network,
    Radar,
    Package,
    FileCode,
    ShieldCheck,
    Wrench,
    MapPin,
    Database
} from "lucide-react";
import {
    IconSparkles,
    IconBriefcase,
    IconTrendingUp,
    IconChartBar,
    IconCoin,
    IconArrowsExchange,
    IconReportAnalytics,
    IconUserCog,
    IconUserPlus,
    IconShieldLock,
    IconKey,
    IconSchool,
    IconDeviceTv,
    IconDeviceDesktop,
    IconTerminal2,
    IconServer,
    IconHeartbeat,
    IconClipboardList,
    IconSettings,
    IconAdjustments,
    IconCpu,
    IconWorld,
    IconLayersIntersect,
    IconHistory,
    IconLock,
    IconUser,
    IconActivity,
    IconChartLine,
    IconBellRinging,
    IconShieldCheck
} from "@tabler/icons-react";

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
                icon: Shield,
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
                icon: Cpu,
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
                icon: FileText,
                path: "/radius/accounting",
                allowedRoles: ["admin", "engineer"],
            },
            {
                name: "Auth Logs",
                icon: Fingerprint,
                path: "/radius/auth-logs",
                allowedRoles: ["admin", "engineer"],
            },
            {
                name: "Quota Management",
                icon: PieChart,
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
                icon: Tag,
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
                icon: Smartphone,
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
                icon: Network,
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
                        icon: FileText,
                        path: "/automation/ztp",
                        allowedRoles: ["admin", "engineer"],
                    },
                    {
                        name: "Templates",
                        icon: FileCode,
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
                        icon: Wrench,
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
                icon: Database,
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
                icon: IconActivity,
                path: "/monitoring",
                allowedRoles: ["admin", "engineer", "operator"],
            },
            {
                name: "Zabbix Telemetry",
                icon: IconChartLine,
                path: "/infrastructure/zabbix",
                allowedRoles: ["admin", "engineer", "operator"],
            },
            {
                name: "Incidents & Alerts",
                icon: IconBellRinging,
                path: "/alerts",
                allowedRoles: ["admin", "engineer", "operator"],
            },
            {
                name: "Security Ops",
                icon: IconShieldCheck,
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
                icon: IconSparkles,
                path: "/ai",
                allowedRoles: ["admin", "engineer"],
                featureFlag: "ai.recommendations",
            },
            {
                name: "Executive Dashboard",
                icon: IconBriefcase,
                path: "/executive",
                allowedRoles: ["admin", "engineer", "viewer"],
            },
            {
                name: "Traffic Analysis",
                icon: IconTrendingUp,
                path: "/traffic",
                allowedRoles: ["admin", "engineer"],
            },
            {
                name: "Router Analytics",
                icon: IconChartBar,
                path: "/monitoring/router-bandwidth",
                allowedRoles: ["admin", "engineer"],
            },
            {
                name: "Network Business",
                icon: IconCoin,
                path: "/analytics",
                allowedRoles: ["admin", "engineer", "viewer"],
                children: [
                    {
                        name: "Traffic Flows",
                        icon: IconArrowsExchange,
                        path: "/analytics/flows",
                        allowedRoles: ["admin", "engineer", "viewer"],
                    },
                ],
            },
            {
                name: "System Reports",
                icon: IconReportAnalytics,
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
                icon: IconUserCog,
                path: "/users",
                allowedRoles: ["admin"],
                children: [
                    {
                        name: "Bulk Import",
                        icon: IconUserPlus,
                        path: "/users/import",
                        allowedRoles: ["admin"],
                    },
                ],
            },
            {
                name: "Access Control",
                icon: IconShieldLock,
                path: "/credentials",
                allowedRoles: ["admin"],
            },
            {
                name: "Device Access",
                icon: IconKey,
                path: "/infrastructure/device-access",
                allowedRoles: ["admin", "engineer"],
            },
            {
                name: "Academic Mgmt",
                icon: IconSchool,
                path: "/academic",
                allowedRoles: ["admin", "engineer"],
            },
            {
                name: "NOC Center",
                icon: IconDeviceTv,
                path: "/noc",
                allowedRoles: ["admin", "engineer", "operator"],
                children: [
                    {
                        name: "Wallboard",
                        icon: IconDeviceDesktop,
                        path: "/noc/wallboard",
                        allowedRoles: ["admin", "engineer", "operator"],
                    },
                ],
            },
            {
                name: "Infrastructure Tools",
                icon: IconTerminal2,
                path: "/infrastructure/tools",
                allowedRoles: ["admin", "engineer"],
                children: [
                    {
                        name: "Infrastructure Overview",
                        icon: IconServer,
                        path: "/infrastructure",
                        allowedRoles: ["admin", "engineer"],
                    },
                    {
                        name: "Infrastructure Zabbix",
                        icon: IconHeartbeat,
                        path: "/infrastructure/zabbix",
                        allowedRoles: ["admin", "engineer"],
                    },
                ],
            },
            {
                name: "Audit Logs",
                icon: IconClipboardList,
                path: "/audit",
                allowedRoles: ["admin", "engineer"],
            },
            {
                name: "System Settings",
                icon: IconSettings,
                path: "/settings",
                allowedRoles: ["*"],
                children: [
                    {
                        name: "General",
                        icon: IconAdjustments,
                        path: "/settings/general",
                        allowedRoles: ["admin"],
                    },
                    {
                        name: "System",
                        icon: IconCpu,
                        path: "/settings/system",
                        allowedRoles: ["admin"],
                    },
                    {
                        name: "Portal",
                        icon: IconWorld,
                        path: "/settings/portal",
                        allowedRoles: ["admin"],
                    },
                    {
                        name: "Features",
                        icon: IconLayersIntersect,
                        path: "/settings/features",
                        allowedRoles: ["admin"],
                    },
                    {
                        name: "Sessions",
                        icon: IconHistory,
                        path: "/settings/sessions",
                        allowedRoles: ["*"],
                    },
                    {
                        name: "Password",
                        icon: IconLock,
                        path: "/settings/password",
                        allowedRoles: ["*"],
                    },
                    {
                        name: "My Profile",
                        icon: IconUser,
                        path: "/profile",
                        allowedRoles: ["*"],
                    },
                ],
            },
        ],
    },
];
