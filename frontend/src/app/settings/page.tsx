// [2026-07-05] [Antigravity]
// CHANGE      : Replaced cyan theme selectors with neutral zinc, removed lucide-react icons in favor of Carbon, and used resolveNavigationRole for admin settings cards.
// REASON      : Satisfy user requirements on page styling matching the NAS operations workspace, and ensure administrative settings are shown to all resolved admins.
// IMPACT      : Settings page layout, styling, and RBAC visibility.
// REF         : none

"use client";

import { BentoCard } from "@/components/ui/BentoCard";
import { BentoGrid } from "@/components/ui/BentoGrid";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { Switch } from "@/components/ui/Switch";
import { useAuth } from "@/context/AuthContext";
import { THEMES, useTheme } from "@/context/ThemeContext";
import { useToast } from "@/context/ToastContext";
import { useConfirmAction } from "@/hooks/useConfirmAction";
import { cn } from "@/lib/utils";
import {
    Checkmark as Check,
    ChevronRight,
    Globe,
    Laptop,
    Moon,
    Security as Shield,
    Sun,
    User,
    SettingsAdjust as SettingsIcon,
} from "@carbon/icons-react";
import { useState } from "react";
import MfaSetupModal from "@/components/features/settings/MfaSetupModal";
import { Button } from "@/components/ui/Button";
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from "@/components/ui/Select";
import { PageHeader } from "@/components/layout/PageHeader";
import { PageContainer } from "@/components/ui/PageContainer";
import { useRouter } from "@/lib/next-compat";
import { resolveNavigationRole } from "@/config/navigation";

// ============================================================================
// COMPONENTS
// ============================================================================

const ThemeSelector = () => {
    const { theme, setTheme } = useTheme();
    const [mode, setMode] = useState<"dark" | "light">("dark");

    const filteredThemes = THEMES.filter((t) => t.type === mode);

    return (
        <div className="space-y-6">
            <div className="flex p-1 rounded-xl bg-zinc-950 border border-zinc-900 w-fit">
                <Button
                    variant={mode === "dark" ? "default" : "ghost"}
                    size="sm"
                    onClick={() => setMode("dark")}
                    className={cn(
                        "rounded-lg transition-all",
                        mode === "dark" && "bg-zinc-800 border-zinc-700 text-zinc-100 hover:bg-zinc-700 shadow-none"
                    )}
                >
                    <Moon className="w-4 h-4 mr-2" /> Dark Mode
                </Button>
                <Button
                    variant={mode === "light" ? "default" : "ghost"}
                    size="sm"
                    onClick={() => setMode("light")}
                    className={cn(
                        "rounded-lg transition-all text-zinc-400 hover:text-white",
                        mode === "light" && "bg-zinc-800 border-zinc-700 text-zinc-100 hover:bg-zinc-700 shadow-none"
                    )}
                >
                    <Sun className="w-4 h-4 mr-2" /> Light Mode
                </Button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {filteredThemes.map((t) => (
                    <button
                        key={t.id}
                        onClick={() => setTheme(t.id)}
                        className={cn(
                            "relative group p-4 rounded-2xl border transition-all duration-300 text-left hover:scale-[1.02]",
                            theme === t.id
                                ? "border-zinc-500 ring-1 ring-zinc-500 bg-zinc-900/30"
                                : "border-zinc-800 hover:border-zinc-700 bg-zinc-950/20"
                        )}
                    >
                        {theme === t.id && (
                            <div className="absolute top-3 right-3 p-1 rounded-full bg-zinc-850 border border-zinc-750 text-zinc-100 shadow-sm">
                                <Check size={12} className="w-3 h-3" />
                            </div>
                        )}

                        <div className="mb-4 space-y-2">
                            <div className="flex gap-2">
                                <div className="w-8 h-8 rounded-full shadow-inner" style={{ backgroundColor: t.colors.bg, border: `2px solid ${t.colors.accent}` }} />
                                <div className="w-8 h-8 rounded-full shadow-sm" style={{ backgroundColor: t.colors.accent }} />
                            </div>
                        </div>

                        <div className="space-y-1">
                            <div className="font-semibold text-sm text-zinc-200">{t.name}</div>
                            <div className="text-xs text-zinc-500 truncate">{t.description}</div>
                        </div>
                    </button>
                ))}
            </div>
        </div>
    );
};

const SettingRow = ({
    label,
    description,
    children,
}: {
    label: string;
    description?: string;
    children: React.ReactNode;
}) => (
    <div className="flex items-center justify-between py-4 border-b border-zinc-900 last:border-0 hover:bg-zinc-900/10 px-2 rounded-lg transition-colors -mx-2">
        <div>
            <p className="font-medium text-zinc-200">{label}</p>
            {description && <p className="text-sm mt-0.5 text-zinc-500">{description}</p>}
        </div>
        {children}
    </div>
);

// ============================================================================
// MAIN PAGE
// ===========================================================================

export default function SettingsPage() {
    const { user } = useAuth();
    const navRouter = useRouter();
    const [showMfaModal, setShowMfaModal] = useState(false);
    const [mfaMode, setMfaMode] = useState<"setup" | "regenerate">("setup");
    const { showError } = useToast();
    const { confirmAction } = useConfirmAction();
    const userRole = resolveNavigationRole(user);

    return (
        <PageContainer className="pb-10 space-y-8">
            <MfaSetupModal
                isOpen={showMfaModal}
                onClose={() => setShowMfaModal(false)}
                onSuccess={() => setShowMfaModal(false)}
                mode={mfaMode}
            />

            <PageHeader
                title="Settings"
                subtitle="Manage your workspace preferences, profile, and system configuration."
                icon={SettingsIcon}
                breadcrumbs={[
                    { label: "Dashboard", href: "/dashboard" },
                    { label: "Settings" }
                ]}
            />

            <BentoGrid>
                {/* Theme Settings - Full Width */}
                <BentoCard colSpan={12} title="Theme & Appearance" icon={Laptop}>
                    <ThemeSelector />
                </BentoCard>

                {/* Account Profile */}
                <BentoCard colSpan={6} title="Account Profile" icon={User}>
                    <div className="space-y-2">
                        <SettingRow label="Username" description={user?.username || "—"}>
                            <StatusBadge status="online" label={userRole === "admin" ? "Super Admin" : "User"} />
                        </SettingRow>
                        <SettingRow label="Email Address" description={user?.email || "—"}>
                            <button className="text-sm font-medium text-zinc-400 hover:text-zinc-200 transition-colors">Edit</button>
                        </SettingRow>
                        <SettingRow label="Full Name" description={user?.full_name || "—"}>
                            <button className="text-sm font-medium text-zinc-400 hover:text-zinc-200 transition-colors">Change</button>
                        </SettingRow>
                    </div>
                </BentoCard>

                {/* Security */}
                <BentoCard colSpan={6} title="Security & Access" icon={Shield}>
                    <div className="space-y-2">
                        <SettingRow label="Password" description="Last changed 30 days ago">
                            <Button variant="outline" size="sm" className="text-xs h-8">
                                Change Password
                            </Button>
                        </SettingRow>
                        <SettingRow label="Two-Factor Auth" description="Secure your account">
                            <div className="flex items-center gap-3">
                                <StatusBadge
                                    status={user?.mfa_enabled ? "online" : "offline"}
                                    label={user?.mfa_enabled ? "Enabled" : "Disabled"}
                                    pulse={user?.mfa_enabled}
                                />
                                <Switch
                                    checked={!!user?.mfa_enabled}
                                    onCheckedChange={(checked) => {
                                        if (checked && !user?.mfa_enabled) {
                                            setMfaMode("setup");
                                            setShowMfaModal(true);
                                        } else if (!checked && user?.mfa_enabled) {
                                            showError("Action Restricted", "To disable MFA, please contact your administrator or use the CLI.");
                                        }
                                    }}
                                />
                            </div>
                        </SettingRow>
                        {user?.mfa_enabled && (
                            <SettingRow label="Recovery Codes" description="Emergency access">
                                <Button
                                    variant="link"
                                    size="sm"
                                    onClick={() => {
                                        confirmAction({
                                            title: "Regenerate Recovery Codes?",
                                            message: "Regenerating recovery codes will invalidate old ones. Continue?",
                                            type: 'warning',
                                            onConfirm: () => {
                                                setMfaMode("regenerate");
                                                setShowMfaModal(true);
                                            }
                                        });
                                    }}
                                    className="p-0 h-auto font-medium text-rose-400 hover:text-rose-300"
                                >
                                    Regenerate
                                </Button>
                            </SettingRow>
                        )}
                        <SettingRow label="Active Sessions" description="Manage login devices">
                            <Button variant="link" size="sm" className="h-auto p-0 flex items-center gap-1 text-zinc-400 hover:text-white">
                                View All <ChevronRight className="w-4 h-4" />
                            </Button>
                        </SettingRow>
                    </div>
                </BentoCard>

                {/* Preferences */}
                <BentoCard colSpan={12} title="Global Preferences" icon={Globe}>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                        <div className="space-y-4">
                            <label className="block text-xs font-semibold text-zinc-500 uppercase tracking-wider">Language & Region</label>
                            <Select defaultValue="en">
                                <SelectTrigger className="w-full bg-zinc-950 border-zinc-800 text-zinc-200">
                                    <SelectValue placeholder="Select language" />
                                </SelectTrigger>
                                <SelectContent className="bg-zinc-900 border-zinc-800 text-zinc-200">
                                    <SelectItem value="en">English (US)</SelectItem>
                                    <SelectItem value="id">Bahasa Indonesia</SelectItem>
                                </SelectContent>
                            </Select>
                        </div>
                        <div className="space-y-4">
                            <label className="block text-xs font-semibold text-zinc-500 uppercase tracking-wider">Timezone</label>
                            <Select defaultValue="Asia/Jakarta">
                                <SelectTrigger className="w-full bg-zinc-950 border-zinc-800 text-zinc-200">
                                    <SelectValue placeholder="Select timezone" />
                                </SelectTrigger>
                                <SelectContent className="bg-zinc-900 border-zinc-800 text-zinc-200">
                                    <SelectItem value="Asia/Jakarta">Asia/Jakarta (GMT+7)</SelectItem>
                                    <SelectItem value="Asia/Makassar">Asia/Makassar (GMT+8)</SelectItem>
                                    <SelectItem value="Asia/Jayapura">Asia/Jayapura (GMT+9)</SelectItem>
                                </SelectContent>
                            </Select>
                        </div>
                    </div>
                </BentoCard>

                {/* General Settings */}
                {userRole === "admin" && (
                    <BentoCard colSpan={6} title="General Settings" icon={Globe}>
                        <div className="flex items-center justify-between">
                            <div>
                                <p className="font-medium text-zinc-200">Campus Information</p>
                                <p className="text-sm text-zinc-500">Name, address, contact, and branding.</p>
                            </div>
                            <Button variant="outline" onClick={() => navRouter.push("/settings/general")}>
                                Configure
                            </Button>
                        </div>
                    </BentoCard>
                )}
                {/* System Configuration (Admin Only) */}
                {userRole === "admin" && (
                    <BentoCard colSpan={6} title="System Configuration" icon={Laptop}>
                        <div className="flex items-center justify-between">
                            <div>
                                <p className="font-medium text-zinc-200">Core System Settings</p>
                                <p className="text-sm text-zinc-500">SMTP, Zabbix, and global configs.</p>
                            </div>
                            <Button variant="outline" onClick={() => navRouter.push("/settings/system")}>
                                Configure
                            </Button>
                        </div>
                    </BentoCard>
                )}
                {/* Captive Portal Editor */}
                {userRole === "admin" && (
                    <BentoCard colSpan={6} title="Captive Portal" icon={Globe}>
                        <div className="flex items-center justify-between">
                            <div>
                                <p className="font-medium text-zinc-200">Portal Customization</p>
                                <p className="text-sm text-zinc-500">Logo, colors, terms, and auth settings.</p>
                            </div>
                            <Button variant="outline" onClick={() => navRouter.push("/settings/portal")}>
                                Edit Portal
                            </Button>
                        </div>
                    </BentoCard>
                )}
            </BentoGrid>

            <div className="text-center text-sm text-zinc-600 pt-8 pb-4">
                <p>CNIAP v2.0.0 • Network Intelligence & Automation for Campus at Scale</p>
            </div>
        </PageContainer>
    );
}

