import {
    Gauge,
    Stethoscope,
    HardDrive,
    DesktopTower,
    IdentificationBadge,
    PlugsConnected,
    Broadcast,
    Graph,
    Receipt,
    Exam,
    Brain,
    ClockCounterClockwise,
    CellSignalHigh,
    ShieldCheckered,
    UserCircle,
    Files,
    CodeBlock,
    Waveform,
    ChartPie,
    WifiHigh,
    Users,
    CreditCard,
    Tag,
    Ticket,
    DeviceMobile,
    MapTrifold,
    ShareNetwork,
    CirclesFour,
    Package,
    Wrench,
    MapPin,
    Database,
    Sparkle,
    Briefcase,
    TrendUp,
    ArrowsLeftRight,
    PresentationChart,
    UserPlus,
    Key,
    GraduationCap,
    Desktop,
    TerminalWindow,
    Gear,
    Sliders,
    Globe,
    Stack,
    Lock,
    BellRinging,
    Monitor,
    Fingerprint,
    CheckCircle,
    IdentificationCard
} from "@phosphor-icons/react";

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
                name: "Ops Dashboard",
                icon: Gauge,
                path: "/dashboard",
                allowedRoles: ["*"],
            },
        ],
    },
    {
        title: "Authentication",
        items: [
            {
                name: "Auth Dashboard",
                icon: Broadcast,
                path: "/radius",
                allowedRoles: ["admin", "engineer", "operator"],
            },
            {
                name: "NAS Inventory",
                icon: HardDrive,
                path: "/radius/nas",
                allowedRoles: ["admin", "engineer"],
            },
            {
                name: "User Directory",
                icon: IdentificationBadge,
                path: "/radius/users",
                allowedRoles: ["admin", "engineer"],
            },
            {
                name: "Radius Profiles",
                icon: IdentificationCard,
                path: "/radius/profiles",
                allowedRoles: ["admin", "engineer"],
            },
            {
                name: "Smart Policy Engine",
                icon: Brain,
                path: "/policy",
                allowedRoles: ["admin", "engineer"],
            },
            {
                name: "Active Sessions",
                icon: PlugsConnected,
                path: "/radius/sessions",
                allowedRoles: ["admin", "engineer", "operator"],
            },
            {
                name: "Accounting Logs",
                icon: Receipt,
                path: "/radius/accounting",
                allowedRoles: ["admin", "engineer"],
            },
            {
                name: "Auth Audit Logs",
                icon: ClockCounterClockwise,
                path: "/radius/auth-logs",
                allowedRoles: ["admin", "engineer"],
            },
            {
                name: "Quota Management",
                icon: ChartPie,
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
                icon: WifiHigh,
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
                        name: "Internet Billing Plans",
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
                icon: Waveform,
                path: "/hotspot/sessions",
                allowedRoles: ["admin", "engineer", "operator"],
            },
            {
                name: "Hotspot Devices",
                icon: DeviceMobile,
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
                icon: MapTrifold,
                path: "/network-map",
                allowedRoles: ["admin", "engineer"],
            },
            {
                name: "Network Topology",
                icon: ShareNetwork,
                path: "/topology",
                allowedRoles: ["admin", "engineer"],
            },
            {
                name: "Network Discovery",
                icon: CirclesFour,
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
                        icon: Files,
                        path: "/automation/ztp",
                        allowedRoles: ["admin", "engineer"],
                    },
                    {
                        name: "Templates",
                        icon: CodeBlock,
                        path: "/automation/templates",
                        allowedRoles: ["admin", "engineer"],
                    },
                    {
                        name: "Compliance",
                        icon: CheckCircle,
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
                icon: Monitor,
                path: "/monitoring",
                allowedRoles: ["admin", "engineer", "operator"],
            },
            {
                name: "Zabbix Telemetry",
                icon: Stethoscope,
                path: "/infrastructure/zabbix",
                allowedRoles: ["admin", "engineer", "operator"],
            },
            {
                name: "Incidents & Alerts",
                icon: BellRinging,
                path: "/alerts",
                allowedRoles: ["admin", "engineer", "operator"],
            },
            {
                name: "Security Ops",
                icon: ShieldCheckered,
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
                icon: Sparkle,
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
                icon: TrendUp,
                path: "/traffic",
                allowedRoles: ["admin", "engineer"],
            },
            {
                name: "Router Analytics",
                icon: CellSignalHigh,
                path: "/monitoring/router-bandwidth",
                allowedRoles: ["admin", "engineer"],
            },
            {
                name: "Traffic Flows",
                icon: ArrowsLeftRight,
                path: "/analytics/flows",
                allowedRoles: ["admin", "engineer", "viewer"],
            },
            {
                name: "System Reports",
                icon: PresentationChart,
                path: "/analytics/reports",
                allowedRoles: ["admin", "engineer", "viewer"],
            },
        ],
    },
    {
        title: "Platform Administration",
        items: [
            {
                name: "User Management",
                icon: UserPlus,
                path: "/users",
                allowedRoles: ["admin"],
            },
            {
                name: "Access Control",
                icon: Fingerprint,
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
                name: "NOC Wallboard",
                icon: Desktop,
                path: "/noc/wallboard",
                allowedRoles: ["admin", "engineer", "operator"],
            },
            {
                name: "Infrastructure Tools",
                icon: TerminalWindow,
                path: "/infrastructure/tools",
                allowedRoles: ["admin", "engineer"],
                children: [
                    {
                        name: "Infrastructure Overview",
                        icon: DesktopTower,
                        path: "/infrastructure",
                        allowedRoles: ["admin", "engineer"],
                    },
                    {
                        name: "Infrastructure Zabbix",
                        icon: Graph,
                        path: "/infrastructure/zabbix",
                        allowedRoles: ["admin", "engineer"],
                    },
                ],
            },
            {
                name: "Audit Logs",
                icon: Exam,
                path: "/audit",
                allowedRoles: ["admin", "engineer"],
            },
            {
                name: "System Settings",
                icon: Gear,
                path: "/settings",
                allowedRoles: ["*"],
                children: [
                    {
                        name: "General",
                        icon: Sliders,
                        path: "/settings/general",
                        allowedRoles: ["admin"],
                    },
                    {
                        name: "System",
                        icon: Brain,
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
                        icon: Stack,
                        path: "/settings/features",
                        allowedRoles: ["admin"],
                    },
                    {
                        name: "Sessions",
                        icon: ClockCounterClockwise,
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
                        icon: UserCircle,
                        path: "/profile",
                        allowedRoles: ["*"],
                    },
                ],
            },
        ],
    },
];
