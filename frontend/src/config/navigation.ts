import {
    Dashboard,
    Security,
    Network_2,
    UserMultiple,
    ConnectionTwoWay,
    Activity,
    DocumentView,
    Time,
    Analytics,
    Wifi,
    SettingsAdjust,
    Tag,
    Ticket,
    ChartLine,
    Mobile,
    Map,
    Network_4,
    Apps,
    InventoryManagement,
    Location,
    DataBase,
    Idea,
    Portfolio,
    SignalStrength,
    ConnectionReceive,
    ReportData,
    UserAvatar,
    Identification,
    Certificate,
    Key,
    Education,
    Terminal,
    Settings,
    Globe,
    Layers,
    Unlocked,
    Notification,
    Screen,
    TaskComplete,
    Chip,
    Script
} from "@carbon/icons-react";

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
                icon: Dashboard,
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
                name: "User Directory",
                icon: UserMultiple,
                path: "/radius/users",
                allowedRoles: ["admin", "engineer"],
            },
            {
                name: "Radius Profiles",
                icon: Certificate,
                path: "/radius/profiles",
                allowedRoles: ["admin", "engineer"],
            },
            {
                name: "Smart Policy Engine",
                icon: Idea,
                path: "/policy",
                allowedRoles: ["admin", "engineer"],
            },
            {
                name: "Active Sessions",
                icon: ConnectionTwoWay,
                path: "/radius/sessions",
                allowedRoles: ["admin", "engineer", "operator"],
            },
            {
                name: "Accounting Logs",
                icon: DocumentView,
                path: "/radius/accounting",
                allowedRoles: ["admin", "engineer"],
            },
            {
                name: "Auth Audit Logs",
                icon: Time,
                path: "/radius/auth-logs",
                allowedRoles: ["admin", "engineer"],
            },
            {
                name: "Quota Management",
                icon: Analytics,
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
                        icon: UserMultiple,
                        path: "/hotspot/profiles",
                        allowedRoles: ["admin", "finance", "operator"],
                    },
                    {
                        name: "Internet Billing Plans",
                        icon: SettingsAdjust,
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
                icon: ChartLine,
                path: "/hotspot/sessions",
                allowedRoles: ["admin", "engineer", "operator"],
            },
            {
                name: "Hotspot Devices",
                icon: Mobile,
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
                icon: Network_4,
                path: "/topology",
                allowedRoles: ["admin", "engineer"],
            },
            {
                name: "Network Discovery",
                icon: Apps,
                path: "/discovery",
                allowedRoles: ["admin", "engineer"],
            },
            {
                name: "Provisioning (ZTP)",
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
            {
                name: "IP Address Mgmt",
                icon: Location,
                path: "/ipam",
                allowedRoles: ["admin", "engineer"],
            },
            {
                name: "Asset Inventory",
                icon: DataBase,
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
                icon: Screen,
                path: "/monitoring",
                allowedRoles: ["admin", "engineer", "operator"],
            },
            {
                name: "Zabbix Telemetry",
                icon: Activity,
                path: "/infrastructure/zabbix",
                allowedRoles: ["admin", "engineer", "operator"],
            },
            {
                name: "Incidents & Alerts",
                icon: Notification,
                path: "/alerts",
                allowedRoles: ["admin", "engineer", "operator"],
            },
            {
                name: "Security Ops",
                icon: Security,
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
                icon: Idea,
                path: "/ai",
                allowedRoles: ["admin", "engineer"],
                featureFlag: "ai.recommendations",
            },
            {
                name: "Executive Dashboard",
                icon: Portfolio,
                path: "/executive",
                allowedRoles: ["admin", "engineer", "viewer"],
            },
            {
                name: "Traffic Analysis",
                icon: ChartLine,
                path: "/traffic",
                allowedRoles: ["admin", "engineer"],
            },
            {
                name: "Router Analytics",
                icon: SignalStrength,
                path: "/monitoring/router-bandwidth",
                allowedRoles: ["admin", "engineer"],
            },
            // [2026-05-17] engineer@sistem.id
            // CHANGE  : Integrated the orphan main /analytics route into the sidebar under the new parent item 'Analytics Overview'.
            // REASON  : Prevents orphan status of the fully functional main analytics dashboard.
            // IMPACT  : Navigation hierarchy, Analytics routes usability
            // REF     : none
            {
                name: "Analytics Overview",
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
                ]
            },
        ],
    },
    {
        title: "Platform Administration",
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
                name: "Academic Mgmt",
                icon: Education,
                path: "/academic",
                allowedRoles: ["admin", "engineer"],
            },
            // [2026-05-17] engineer@sistem.id
            // CHANGE  : Nest the orphan main /noc route as parent of NOC Wallboard and register /infrastructure/status as System Status child under Infrastructure Tools.
            // REASON  : Resolves orphan navigation status and improves dashboard reachability.
            // IMPACT  : Sidebar configuration, NOC and Infrastructure pages discovery
            // REF     : none
            {
                name: "NOC Center",
                icon: Screen,
                path: "/noc",
                allowedRoles: ["admin", "engineer", "operator"],
                children: [
                    {
                        name: "NOC Wallboard",
                        icon: Screen,
                        path: "/noc/wallboard",
                        allowedRoles: ["admin", "engineer", "operator"],
                    },
                ]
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
                    {
                        name: "Infrastructure Zabbix",
                        icon: Activity,
                        path: "/infrastructure/zabbix",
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
                        name: "Portal",
                        icon: Globe,
                        path: "/settings/portal",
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
