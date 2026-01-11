"use client";

import { useState, useEffect } from "react";
import { AlertTriangle, Shield, Info, Clock, Trash2 } from "lucide-react";

interface PrivacySettingsProps {
    onSave?: (settings: PrivacyConfig) => void;
}

interface PrivacyConfig {
    retentionEnabled: boolean;
    retentionDays: number;
    anonymizeAfterRetention: boolean;
}

const RETENTION_OPTIONS = [
    { value: 0, label: "Permanent", warning: true },
    { value: 3, label: "3 days", warning: false },
    { value: 7, label: "7 days", warning: false },
    { value: 30, label: "30 days", warning: false },
    { value: 90, label: "90 days (Recommended)", warning: false },
    { value: 180, label: "6 months", warning: false },
    { value: 365, label: "1 year", warning: false },
    { value: 730, label: "2 years", warning: true },
];

/**
 * PrivacySettings Component.
 *
 * Configures data retention and anonymization policies for PII.
 * Includes GDPR/compliance warnings for extended retention.
 */
export default function PrivacySettings({ onSave }: PrivacySettingsProps) {
    const [config, setConfig] = useState<PrivacyConfig>({
        retentionEnabled: true,
        retentionDays: 90,
        anonymizeAfterRetention: true,
    });
    const [showWarning, setShowWarning] = useState(false);
    const [isSaving, setIsSaving] = useState(false);

    // Check if current selection needs warning
    useEffect(() => {
        const selectedOption = RETENTION_OPTIONS.find(
            (opt) => opt.value === config.retentionDays
        );
        setShowWarning(selectedOption?.warning || config.retentionDays > 365);
    }, [config.retentionDays]);

    const handleSave = async () => {
        setIsSaving(true);
        try {
            // API call would go here
            // await apiFetch('/api/v1/settings/privacy', { method: 'PUT', body: JSON.stringify(config) });
            onSave?.(config);
        } finally {
            setIsSaving(false);
        }
    };

    return (
        <div className="bg-slate-800/50 border border-slate-700 rounded-xl p-6 space-y-6">
            {/* Header */}
            <div className="flex items-center gap-3">
                <div className="p-2 bg-emerald-500/20 rounded-lg">
                    <Shield className="w-6 h-6 text-emerald-400" />
                </div>
                <div>
                    <h2 className="text-lg font-semibold text-white">
                        Privacy &amp; Data Retention
                    </h2>
                    <p className="text-sm text-slate-400">
                        Configure how long PII data is stored before anonymization
                    </p>
                </div>
            </div>

            {/* Enable Toggle */}
            <div className="flex items-center justify-between p-4 bg-slate-900/50 rounded-lg">
                <div className="flex items-center gap-3">
                    <Clock className="w-5 h-5 text-slate-400" />
                    <div>
                        <p className="text-white font-medium">Enable Retention Policy</p>
                        <p className="text-sm text-slate-400">
                            Automatically anonymize data after the retention period
                        </p>
                    </div>
                </div>
                <button
                    onClick={() =>
                        setConfig((c) => ({ ...c, retentionEnabled: !c.retentionEnabled }))
                    }
                    className={`relative w-12 h-6 rounded-full transition-colors ${config.retentionEnabled ? "bg-emerald-500" : "bg-slate-600"
                        }`}
                >
                    <span
                        className={`absolute top-1 w-4 h-4 rounded-full bg-white transition-transform ${config.retentionEnabled ? "left-7" : "left-1"
                            }`}
                    />
                </button>
            </div>

            {/* Retention Period Dropdown */}
            <div className="space-y-2">
                <label className="flex items-center gap-2 text-sm font-medium text-slate-300">
                    Retention Period
                    <span
                        className="group relative cursor-help"
                        title="Data older than this will be anonymized or deleted"
                    >
                        <Info className="w-4 h-4 text-slate-500" />
                        <span className="absolute bottom-full left-1/2 -translate-x-1/2 mb-2 px-3 py-2 bg-slate-900 text-xs text-slate-300 rounded-lg opacity-0 group-hover:opacity-100 transition-opacity whitespace-nowrap z-10 border border-slate-700">
                            Data older than this will be anonymized or deleted
                        </span>
                    </span>
                </label>
                <select
                    value={config.retentionDays}
                    onChange={(e) =>
                        setConfig((c) => ({ ...c, retentionDays: Number(e.target.value) }))
                    }
                    disabled={!config.retentionEnabled}
                    className="w-full p-3 bg-slate-900 border border-slate-600 rounded-lg text-white focus:ring-2 focus:ring-emerald-500 focus:border-transparent disabled:opacity-50"
                >
                    {RETENTION_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                            {opt.label} {opt.warning ? "⚠️" : ""}
                        </option>
                    ))}
                </select>
            </div>

            {/* Compliance Warning */}
            {showWarning && config.retentionEnabled && (
                <div className="flex items-start gap-3 p-4 bg-amber-500/10 border border-amber-500/30 rounded-lg">
                    <AlertTriangle className="w-5 h-5 text-amber-400 flex-shrink-0 mt-0.5" />
                    <div className="text-sm">
                        <p className="font-medium text-amber-400">Compliance Warning</p>
                        <p className="text-amber-300/80 mt-1">
                            <strong>GDPR</strong> and <strong>UU PDP Indonesia</strong>{" "}
                            recommend storing PII data for no longer than necessary (typically
                            ≤ 1 year) unless there&apos;s a documented legitimate purpose.
                        </p>
                        <p className="text-amber-300/60 mt-2 text-xs">
                            Make sure you have a valid business justification if retaining
                            data beyond 365 days.
                        </p>
                    </div>
                </div>
            )}

            {/* Action After Retention */}
            <div className="space-y-3">
                <label className="text-sm font-medium text-slate-300">
                    Action After Retention Period
                </label>
                <div className="grid grid-cols-2 gap-3">
                    <button
                        onClick={() =>
                            setConfig((c) => ({ ...c, anonymizeAfterRetention: true }))
                        }
                        disabled={!config.retentionEnabled}
                        className={`p-4 rounded-lg border text-left transition-all ${config.anonymizeAfterRetention
                            ? "bg-emerald-500/20 border-emerald-500 text-emerald-400"
                            : "bg-slate-900/50 border-slate-600 text-slate-400 hover:border-slate-500"
                            } disabled:opacity-50`}
                    >
                        <Shield className="w-5 h-5 mb-2" />
                        <p className="font-medium">Anonymize</p>
                        <p className="text-xs opacity-70">
                            Hash IPs, remove MACs. Data structure preserved.
                        </p>
                    </button>
                    <button
                        onClick={() =>
                            setConfig((c) => ({ ...c, anonymizeAfterRetention: false }))
                        }
                        disabled={!config.retentionEnabled}
                        className={`p-4 rounded-lg border text-left transition-all ${!config.anonymizeAfterRetention
                            ? "bg-red-500/20 border-red-500 text-red-400"
                            : "bg-slate-900/50 border-slate-600 text-slate-400 hover:border-slate-500"
                            } disabled:opacity-50`}
                    >
                        <Trash2 className="w-5 h-5 mb-2" />
                        <p className="font-medium">Delete</p>
                        <p className="text-xs opacity-70">
                            Permanently remove records. Cannot be undone.
                        </p>
                    </button>
                </div>
            </div>

            {/* Info Box */}
            <div className="flex items-start gap-3 p-4 bg-blue-500/10 border border-blue-500/30 rounded-lg">
                <Info className="w-5 h-5 text-blue-400 flex-shrink-0 mt-0.5" />
                <div className="text-sm text-blue-300/80">
                    <p>
                        <strong>How it works:</strong> Raw IP addresses and locations are
                        always visible in the app dashboard. Only after the retention period
                        expires, the system will automatically hash or delete old records
                        during the daily maintenance window (02:00 AM).
                    </p>
                </div>
            </div>

            {/* Save Button */}
            <button
                onClick={handleSave}
                disabled={isSaving}
                className="w-full py-3 px-4 bg-emerald-500 hover:bg-emerald-600 text-white font-medium rounded-lg transition-colors disabled:opacity-50"
            >
                {isSaving ? "Saving..." : "Save Settings"}
            </button>
        </div>
    );
}
