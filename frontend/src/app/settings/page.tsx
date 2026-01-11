"use client";

import { BentoCard } from "@/components/ui/BentoCard";
import { BentoGrid } from "@/components/ui/BentoGrid";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { Switch } from "@/components/ui/switch";
import { useAuth } from "@/context/AuthContext";
import { THEMES, useTheme } from "@/context/ThemeContext";
import { cn } from "@/lib/utils";
import {
    Check,
    ChevronRight,
    Globe,
    Laptop,
    Moon,
    Shield,
    Sun,
    User,
} from "lucide-react";
import { useState } from "react";
import MfaSetupModal from "@/components/settings/MfaSetupModal";
import { Button } from "@/components/ui/button";

// ============================================================================
// COMPONENTS
// ============================================================================

const ThemeSelector = () => {
    const { theme, setTheme } = useTheme();
    const [mode, setMode] = useState<"dark" | "light">("dark");

    const filteredThemes = THEMES.filter((t) => t.type === mode);

    return (
        <div className="space-y-6">
            <div className="flex p-1 rounded-xl bg-black/20 border border-white/5 w-fit">
                <button
                    onClick={() => setMode("dark")}
                    className={cn(
                        "px-4 py-2 rounded-lg text-sm font-medium transition-all flex items-center gap-2",
                        mode === "dark"
                            ? "bg-primary text-white shadow-lg shadow-primary/25"
                            : "text-muted-foreground hover:text-white"
                    )}
                >
                    <Moon className="w-4 h-4" /> Dark Mode
                </button>
                <button
                    onClick={() => setMode("light")}
                    className={cn(
                        "px-4 py-2 rounded-lg text-sm font-medium transition-all flex items-center gap-2",
                        mode === "light"
                            ? "bg-primary text-white shadow-lg shadow-primary/25"
                            : "text-muted-foreground hover:text-white"
                    )}
                >
                    <Sun className="w-4 h-4" /> Light Mode
                </button>
            </div>

            <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
                {filteredThemes.map((t) => (
                    <button
                        key={t.id}
                        onClick={() => setTheme(t.id)}
                        className={cn(
                            "relative group p-4 rounded-2xl border transition-all duration-300 text-left hover:scale-[1.02]",
                            theme === t.id
                                ? "border-primary ring-1 ring-primary shadow-lg shadow-primary/10"
                                : "border-border hover:border-primary/50"
                        )}
                        style={{ backgroundColor: t.colors.bg }}
                    >
                        {theme === t.id && (
                            <div className="absolute top-3 right-3 p-1 rounded-full bg-primary text-white shadow-sm">
                                <Check className="w-3 h-3" />
                            </div>
                        )}

                        <div className="mb-4 space-y-2">
                            <div className="flex gap-2">
                                <div className="w-8 h-8 rounded-full shadow-inner" style={{ backgroundColor: t.colors.bg, border: `2px solid ${t.colors.accent}` }} />
                                <div className="w-8 h-8 rounded-full shadow-sm" style={{ backgroundColor: t.colors.accent }} />
                            </div>
                        </div>

                        <div className="space-y-1">
                            <div className="font-semibold text-sm" style={{ color: t.colors.accent }}>{t.name}</div>
                            <div className="text-xs opacity-70 truncate text-foreground">{t.description}</div>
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
    <div className="flex items-center justify-between py-4 border-b border-border/50 last:border-0">
        <div>
            <p className="font-medium text-foreground">{label}</p>
            {description && <p className="text-sm mt-0.5 text-muted-foreground">{description}</p>}
        </div>
        {children}
    </div>
);

// ============================================================================
// MAIN PAGE
// ===========================================================================

export default function SettingsPage() {
    const { user } = useAuth();
    const [showMfaModal, setShowMfaModal] = useState(false);
    const [mfaMode, setMfaMode] = useState<"setup" | "regenerate">("setup");

    return (
        <div className="pb-10 animate-fade-in space-y-8">
            <MfaSetupModal
                isOpen={showMfaModal}
                onClose={() => setShowMfaModal(false)}
                onSuccess={() => setShowMfaModal(false)}
                mode={mfaMode}
            />

            {/* Header */}
            <div>
                <h1 className="text-3xl font-bold text-foreground">Settings</h1>
                <p className="text-muted-foreground mt-2">Manage your workspace preferences</p>
            </div>

            <BentoGrid>
                {/* Theme Settings - Full Width */}
                <BentoCard colSpan={12} title="Theme & Appearance" icon={Laptop}>
                    <ThemeSelector />
                </BentoCard>

                {/* Account Profile */}
                <BentoCard colSpan={6} title="Account Profile" icon={User}>
                    <div className="space-y-2">
                        <SettingRow label="Username" description={user?.username || "—"}>
                            <StatusBadge status="online" label={user?.is_superuser ? "Super Admin" : "User"} />
                        </SettingRow>
                        <SettingRow label="Email Address" description={user?.email || "—"}>
                            <button className="text-sm font-medium text-primary hover:underline">Edit</button>
                        </SettingRow>
                        <SettingRow label="Full Name" description={user?.full_name || "—"}>
                            <button className="text-sm font-medium text-primary hover:underline">Change</button>
                        </SettingRow>
                    </div>
                </BentoCard>

                {/* Security */}
                <BentoCard colSpan={6} title="Security & Access" icon={Shield}>
                    <div className="space-y-2">
                        <SettingRow label="Password" description="Last changed 30 days ago">
                            <button className="px-3 py-1.5 rounded-lg bg-white/5 border border-white/10 hover:bg-white/10 text-xs font-medium transition-colors">
                                Change Password
                            </button>
                        </SettingRow>
                        <SettingRow label="Two-Factor Auth" description="Secure your account">
                            <div className="flex items-center gap-3">
                                <StatusBadge
                                    status={user?.mfa_enabled ? "online" : "offline"}
                                    label={user?.mfa_enabled ? "Enabled" : "Disabled"}
                                />
                                <Switch
                                    checked={!!user?.mfa_enabled}
                                    onCheckedChange={(checked) => {
                                        if (checked && !user?.mfa_enabled) {
                                            setMfaMode("setup");
                                            setShowMfaModal(true);
                                        } else if (!checked && user?.mfa_enabled) {
                                            // TODO: Disable flow (optional for now, user asked for Setup)
                                            alert("To disable MFA, please contact your administrator or use the CLI.");
                                        }
                                    }}
                                />
                            </div>
                        </SettingRow>
                        {user?.mfa_enabled && (
                            <SettingRow label="Recovery Codes" description="Emergency access">
                                <button
                                    onClick={() => {
                                        // Reuse the modal but jump to backup step?
                                        // For now, let's just trigger a re-generation or view flow. 
                                        // Since backend only returns them ONCE, we can only re-generate.
                                        // We should prompt confirm before regenerating.
                                        if (confirm("Regenerating recovery codes will invalidate old ones. Continue?")) {
                                            setMfaMode("regenerate");
                                            setShowMfaModal(true);
                                        }
                                    }}
                                    className="text-sm font-medium text-primary hover:underline"
                                >
                                    Regenerate
                                </button>
                            </SettingRow>
                        )}
                        <SettingRow label="Active Sessions" description="Manage login devices">
                            <button className="flex items-center gap-1 text-sm font-medium text-primary hover:underline">
                                View All <ChevronRight className="w-4 h-4" />
                            </button>
                        </SettingRow>
                    </div>
                </BentoCard>

                {/* Preferences */}
                <BentoCard colSpan={12} title="Global Preferences" icon={Globe}>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                        <div className="space-y-4">
                            <label className="block text-sm font-medium text-muted-foreground uppercase tracking-wider">Language & Region</label>
                            <select
                                className="w-full px-3 py-2 rounded-xl border transition-all outline-none focus:ring-2 focus:ring-[var(--color-primary)]/20 focus:border-[var(--color-primary)]"
                                style={{
                                    backgroundColor: "var(--color-input)",
                                    borderColor: "var(--color-border)",
                                    color: "var(--color-foreground)"
                                }}
                            >
                                <option value="en">English (US)</option>
                                <option value="id">Bahasa Indonesia</option>
                            </select>
                        </div>
                        <div className="space-y-4">
                            <label className="block text-sm font-medium text-muted-foreground uppercase tracking-wider">Timezone</label>
                            <select
                                className="w-full px-3 py-2 rounded-xl border transition-all outline-none focus:ring-2 focus:ring-[var(--color-primary)]/20 focus:border-[var(--color-primary)]"
                                style={{
                                    backgroundColor: "var(--color-input)",
                                    borderColor: "var(--color-border)",
                                    color: "var(--color-foreground)"
                                }}
                            >
                                <option value="Asia/Jakarta">Asia/Jakarta (GMT+7)</option>
                                <option value="Asia/Makassar">Asia/Makassar (GMT+8)</option>
                                <option value="Asia/Jayapura">Asia/Jayapura (GMT+9)</option>
                            </select>
                        </div>
                    </div>
                </BentoCard>
                {/* General Settings */}
                {user?.is_superuser && (
                    <BentoCard colSpan={6} title="General Settings" icon={Globe}>
                        <div className="flex items-center justify-between">
                            <div>
                                <p className="font-medium text-foreground">Campus Information</p>
                                <p className="text-sm text-muted-foreground">Name, address, contact, and branding.</p>
                            </div>
                            <Button variant="outline" onClick={() => window.location.href = "/settings/general"}>
                                Configure
                            </Button>
                        </div>
                    </BentoCard>
                )}
                {/* System Configuration (Admin Only) */}
                {user?.is_superuser && (
                    <BentoCard colSpan={6} title="System Configuration" icon={Laptop}>
                        <div className="flex items-center justify-between">
                            <div>
                                <p className="font-medium text-foreground">Core System Settings</p>
                                <p className="text-sm text-muted-foreground">SMTP, Zabbix, and global configs.</p>
                            </div>
                            <Button variant="outline" onClick={() => window.location.href = "/settings/system"}>
                                Configure
                            </Button>
                        </div>
                    </BentoCard>
                )}
                {/* Captive Portal Editor */}
                {user?.is_superuser && (
                    <BentoCard colSpan={6} title="Captive Portal" icon={Globe}>
                        <div className="flex items-center justify-between">
                            <div>
                                <p className="font-medium text-foreground">Portal Customization</p>
                                <p className="text-sm text-muted-foreground">Logo, colors, terms, and auth settings.</p>
                            </div>
                            <Button variant="outline" onClick={() => window.location.href = "/settings/portal"}>
                                Edit Portal
                            </Button>
                        </div>
                    </BentoCard>
                )}
            </BentoGrid>

            <div className="text-center text-sm text-muted-foreground pt-8">
                <p>CNIAP v2.0.0 • Network Intelligence & Automation for Campus at Scale</p>
            </div>
        </div>
    );
}

