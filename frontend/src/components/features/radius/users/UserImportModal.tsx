// [2026-05-10] Antigravity
// CHANGE  : Redesigned Identity Bulk Provisioning into a centered 'WinBox-style' Modal
// REASON  : User feedback: align User Import UX with NAS/WinBox standards for consistency
// IMPACT  : RADIUS Identity management flow; improved industrial operational UX
// REF     : WINBOX-UX-REDESIGN, IDENTITY-REGISTRY-OPTIMIZATION

"use client";

import React, { useState, useRef } from 'react';
import {
    Dialog,
    DialogContent,
    DialogClose,
    DialogTitle,
} from "@/components/ui/Dialog";
import { Button } from '@/components/ui/Button';
import { 
    IconCheck as Check,
    IconUpload as Upload,
    IconFileSpreadsheet,
    IconListDetails,
    IconBulb,
    IconShieldCheck as Shield,
    IconX as X,
    IconDownload as Download,
    IconActivity as Activity,
    IconAlertCircle as AlertCircle
} from '@tabler/icons-react';
import { bulkCreateRadiusUsers, getRadiusUsers, type RadiusUserCreatePayload } from '@/services/radius-api';
import { useToast } from '@/context/ToastContext';
import { cn } from '@/lib/utils';

interface UserImportModalProps {
    isOpen: boolean;
    onClose: () => void;
    onSuccess: () => void;
}

interface ImportResult {
    created: string[];
    failed: { username: string; reason: string }[];
    total_processed: number;
}

export function UserImportModal({ isOpen, onClose, onSuccess }: UserImportModalProps) {
    const [file, setFile] = useState<File | null>(null);
    const [isUploading, setIsUploading] = useState(false);
    const [result, setResult] = useState<ImportResult | null>(null);
    const [activeTab, setActiveTab] = useState<'import' | 'export' | 'templates'>('import');
    const fileInputRef = useRef<HTMLInputElement>(null);
    const { showSuccess, showError } = useToast();

    const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        const selectedFile = e.target.files?.[0];
        if (!selectedFile) return;

        const isCSV = selectedFile.name.endsWith('.csv');
        if (isCSV) {
            setFile(selectedFile);
            setResult(null);
        } else {
            showError('Invalid Format', 'Please upload a valid CSV manifest for identities.');
        }
    };

    const parseCSV = async (file: File): Promise<RadiusUserCreatePayload[]> => {
        const text = await file.text();
        const lines = text.split(/\r?\n/);
        const headers = lines[0].split(",").map(h => h.trim().toLowerCase());
        
        const users: RadiusUserCreatePayload[] = [];
        for (let i = 1; i < lines.length; i++) {
            if (!lines[i].trim()) continue;
            const values = lines[i].split(",").map(v => v.trim());
            const user: Record<string, string> = {};
            headers.forEach((header, index) => {
                user[header] = values[index];
            });
            
            if (user.username && user.password) {
                users.push({
                    username: user.username,
                    password: user.password,
                    comment: user.comment || "",
                    groups: user.groups ? user.groups.split(";").map((g: string) => g.trim()) : []
                });
            }
        }
        return users;
    };

    const handleUpload = async () => {
        if (!file) return;

        setIsUploading(true);
        try {
            const users = await parseCSV(file);
            if (users.length === 0) {
                showError('Empty Manifest', 'No valid identity records found in CSV.');
                setIsUploading(false);
                return;
            }

            const response = await bulkCreateRadiusUsers({ users });
            setResult(response);
            
            if (response.created.length > 0) {
                showSuccess('Provisioning Successful', `Established ${response.created.length} identities in vault.`);
                onSuccess();
            } else if (response.failed.length > 0) {
                showError('Provisioning Exceptions', 'Bulk ingestion completed with critical exceptions.');
            }
        } catch (err) {
            showError('Operation Failed', (err as Error).message || 'Failed to process identity manifest.');
        } finally {
            setIsUploading(false);
        }
    };

    const handleDownloadTemplate = () => {
        const headers = ["username", "password", "groups", "comment"];
        const examples = [
            ["john.doe", "Pass1234", "standard", "NOC Admin"],
            ["jane.smith", "SecurePass789", "premium;staff", "Technical Lead"]
        ];
        
        const csvContent = [headers, ...examples].map(row => row.join(",")).join("\n");
        const blob = new Blob([csvContent], { type: 'text/csv' });
        const url = window.URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = 'user_import_template.csv';
        document.body.appendChild(a);
        a.click();
        window.URL.revokeObjectURL(url);
        document.body.removeChild(a);
    };

    const handleExport = async () => {
        try {
            const users = await getRadiusUsers({ limit: 10000 });
            const headers = ["username", "full_name", "comment", "is_active", "groups"];
            const rows = users.map(u => [
                u.username,
                u.full_name || '',
                u.comment || '',
                u.is_active ? 'TRUE' : 'FALSE',
                (u.groups || []).join(";")
            ]);
            
            const csvContent = [headers, ...rows].map(row => row.join(",")).join("\n");
            const blob = new Blob([csvContent], { type: 'text/csv' });
            const url = window.URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            const timestamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 16);
            a.download = `identity_vault_export_${timestamp}.csv`;
            document.body.appendChild(a);
            a.click();
            window.URL.revokeObjectURL(url);
            document.body.removeChild(a);
            
            showSuccess('Export Successful', 'Identity registry extracted to CSV.');
        } catch {
            showError('Export Failed', 'Failed to generate identity export.');
        }
    };

    const navTabs = [
        { id: 'import', label: 'Batch provisioning', icon: <Upload size={14} /> },
        { id: 'templates', label: 'Identity schemas', icon: <IconFileSpreadsheet size={14} /> },
        { id: 'export', label: 'Vault export', icon: <Download size={14} /> }
    ];

    return (
        <Dialog open={isOpen} onOpenChange={onClose}>
            <DialogContent className="max-w-4xl bg-[#0c0c0e] border-zinc-900 p-0 overflow-hidden shadow-2xl shadow-black rounded-none [&>button]:hidden">
                <DialogTitle className="sr-only">Identity Orchestration</DialogTitle>
                
                {/* WinBox Title Bar */}
                <div className="bg-[#1a1a1e] px-4 py-2 flex items-center justify-between border-b border-zinc-900 select-none">
                    <div className="flex items-center gap-2">
                        <div className="w-5 h-5 bg-zinc-800 flex items-center justify-center text-zinc-400 rounded-[2px] border border-zinc-700/50 shadow-inner">
                            <Shield size={14} className="stroke-[2.5px] animate-heartbeat" />
                        </div>
                        <span className="text-[11px] font-bold text-zinc-300 tracking-tight !normal-case">
                            Identity orchestration: Registry maintenance
                        </span>
                    </div>
                    <div className="flex items-center gap-1">
                        <DialogClose className="hover:bg-rose-500/20 p-1 transition-colors group">
                            <X size={14} className="text-zinc-400 group-hover:text-rose-500" />
                        </DialogClose>
                    </div>
                </div>

                <div className="flex h-[540px]">
                    {/* Industrial Zinc Rail */}
                    <div className="w-52 bg-[#0c0c0e] border-r border-zinc-900/80 p-1.5 flex flex-col gap-0.5">
                        {navTabs.map(tab => (
                            <button
                                key={tab.id}
                                onClick={() => {
                                    setActiveTab(tab.id as 'import' | 'export' | 'templates');
                                    if (tab.id !== 'import') setResult(null);
                                }}
                                className={cn(
                                    "flex items-center gap-3 px-4 py-2.5 text-[11px] font-bold transition-all border-l-2 !normal-case active:scale-[0.98]",
                                    activeTab === tab.id 
                                        ? "bg-zinc-900/50 border-zinc-300 text-zinc-100 shadow-[inset_0_0_20px_rgba(255,255,255,0.02)]" 
                                        : "border-transparent text-zinc-500 hover:text-zinc-300 hover:bg-zinc-900/30"
                                )}
                            >
                                <span className={cn("transition-colors", activeTab === tab.id ? "text-zinc-100" : "text-zinc-600")}>
                                    {tab.icon}
                                </span>
                                {tab.label}
                            </button>
                        ))}
                    </div>

                    {/* Content Area */}
                    <div className="flex-1 flex flex-col bg-zinc-950 relative">
                        <div className="flex-1 overflow-y-auto p-8 custom-scrollbar">
                            {activeTab === 'import' && (
                                <div className="space-y-6">
                                    {!result ? (
                                        <>
                                            <div className="space-y-1">
                                                <h3 className="text-[14px] font-bold text-zinc-100 tracking-tight">Batch provisioning protocol</h3>
                                                <p className="text-[11px] text-zinc-500 font-medium">Upload identity manifests in CSV format for automated RADIUS provisioning.</p>
                                            </div>

                                            <div
                                                onClick={() => fileInputRef.current?.click()}
                                                className={cn(
                                                    "relative group cursor-pointer border-2 border-dashed transition-all p-12 flex flex-col items-center gap-4",
                                                    file ? "border-emerald-500/30 bg-emerald-500/5" : "border-zinc-800 bg-zinc-900/20 hover:bg-zinc-900/40 hover:border-zinc-700"
                                                )}
                                            >
                                                <input
                                                    type="file"
                                                    ref={fileInputRef}
                                                    onChange={handleFileChange}
                                                    accept=".csv"
                                                    className="hidden"
                                                />
                                                
                                                <div className={cn(
                                                    "w-16 h-16 rounded-none flex items-center justify-center transition-transform group-hover:scale-110",
                                                    file ? "bg-emerald-500/20 text-emerald-500" : "bg-zinc-900 text-zinc-500"
                                                )}>
                                                    {file ? <Check className="w-8 h-8" /> : <Upload className="w-8 h-8" />}
                                                </div>

                                                <div className="flex flex-col items-center text-center gap-1">
                                                    <span className="text-[12px] font-bold text-zinc-100">
                                                        {file ? file.name : "Select identity manifest"}
                                                    </span>
                                                    <span className="text-[10px] text-zinc-500 font-medium max-w-[240px]">
                                                        {file 
                                                            ? `Ready for ingestion (${(file.size / 1024).toFixed(1)} KB)`
                                                            : "Drag and drop or browse for CSV identity file"
                                                        }
                                                    </span>
                                                </div>
                                            </div>

                                            <div className="p-5 bg-zinc-900/50 border border-zinc-800 flex gap-4">
                                                <div className="p-2 bg-zinc-800 h-fit">
                                                    <IconBulb className="w-4 h-4 text-amber-500" />
                                                </div>
                                                <div className="space-y-1">
                                                    <span className="text-[11px] font-bold text-zinc-100">Manifest Standard</span>
                                                    <p className="text-[10px] text-zinc-500 leading-relaxed font-medium">
                                                        Required headers: <code className="text-emerald-400">username, password, groups, comment</code>. 
                                                        Multiple groups should be semicolon-separated (e.g. &quot;vip;staff&quot;).
                                                    </p>
                                                </div>
                                            </div>
                                        </>
                                    ) : (
                                        <div className="animate-in fade-in slide-in-from-bottom-2 duration-300">
                                            <div className="border border-zinc-800 bg-zinc-900/20 overflow-hidden shadow-2xl">
                                                <div className="px-6 py-4 border-b border-zinc-800 bg-zinc-900/50 flex items-center justify-between">
                                                    <span className="text-[11px] font-bold text-zinc-100">Provisioning report</span>
                                                    <span className="text-[10px] font-bold text-zinc-500 tracking-tight">Vault-v1.0</span>
                                                </div>
                                                <div className="grid grid-cols-3 divide-x divide-zinc-800">
                                                    <div className="p-6 flex flex-col items-center gap-2">
                                                        <span className="text-[10px] font-bold text-zinc-500">Total processed</span>
                                                        <span className="text-xl font-mono font-bold text-zinc-100">{result.total_processed}</span>
                                                    </div>
                                                    <div className="p-6 flex flex-col items-center gap-2">
                                                        <span className="text-[10px] font-bold text-emerald-500">Established</span>
                                                        <span className="text-xl font-mono font-bold text-emerald-500">{result.created.length}</span>
                                                    </div>
                                                    <div className="p-6 flex flex-col items-center gap-2">
                                                        <span className="text-[10px] font-bold text-rose-500">Exceptions</span>
                                                        <span className="text-xl font-mono font-bold text-rose-500">{result.failed.length}</span>
                                                    </div>
                                                </div>

                                                {result.failed.length > 0 && (
                                                    <div className="border-t border-zinc-800">
                                                        <div className="max-h-[200px] overflow-y-auto custom-scrollbar">
                                                            <table className="w-full text-left">
                                                                <thead className="bg-zinc-900/50 border-b border-zinc-800 sticky top-0 z-10">
                                                                    <tr>
                                                                        <th className="px-6 py-2 text-[9px] font-bold text-zinc-500 uppercase tracking-widest">Identifier</th>
                                                                        <th className="px-6 py-2 text-[9px] font-bold text-zinc-500 uppercase tracking-widest">Exception detail</th>
                                                                    </tr>
                                                                </thead>
                                                                <tbody className="divide-y divide-zinc-800/50">
                                                                    {result.failed.map((err, i) => (
                                                                        <tr key={i} className="hover:bg-rose-500/5 transition-colors">
                                                                            <td className="px-6 py-2.5 text-[10px] font-bold text-rose-200">{err.username}</td>
                                                                            <td className="px-6 py-2.5 text-[10px] text-rose-500 font-medium">{err.reason}</td>
                                                                        </tr>
                                                                    ))}
                                                                </tbody>
                                                            </table>
                                                        </div>
                                                    </div>
                                                )}
                                            </div>
                                        </div>
                                    )}
                                </div>
                            )}

                            {activeTab === 'templates' && (
                                <div className="space-y-6">
                                    <div className="space-y-1">
                                        <h3 className="text-[14px] font-bold text-zinc-100 tracking-tight">Provisioning Templates</h3>
                                        <p className="text-[11px] text-zinc-500 font-medium">Download standardized schemas to ensure error-free identity ingestion.</p>
                                    </div>

                                    <div className="p-12 border border-zinc-800 bg-zinc-900/20 flex flex-col items-center gap-6">
                                        <div className="w-20 h-20 bg-zinc-800/50 flex items-center justify-center text-zinc-500">
                                            <IconListDetails size={40} strokeWidth={1.5} />
                                        </div>
                                        <div className="text-center space-y-1">
                                            <span className="text-[12px] font-bold text-zinc-100">Standard CSV Template</span>
                                            <p className="text-[10px] text-zinc-500 font-medium">Includes sample records for users, groups, and operational comments.</p>
                                        </div>
                                        <Button 
                                            onClick={handleDownloadTemplate}
                                            className="h-10 bg-zinc-200 hover:bg-white text-zinc-950 font-bold text-[11px] px-8 rounded-none shadow-xl active:scale-[0.98]"
                                        >
                                            DOWNLOAD CSV TEMPLATE
                                        </Button>
                                    </div>

                                    <div className="p-5 bg-blue-500/5 border border-blue-500/10 flex gap-4">
                                        <div className="p-2 bg-blue-500/10 h-fit">
                                            <IconBulb className="w-4 h-4 text-blue-400" />
                                        </div>
                                        <div className="space-y-1">
                                            <span className="text-[11px] font-bold text-blue-100">Operational Guidance</span>
                                            <p className="text-[10px] text-blue-400/80 leading-relaxed">
                                                Identifiers must be unique across the vault. passwords should adhere to established security policies (min 8 chars, alphanumeric).
                                            </p>
                                        </div>
                                    </div>
                                </div>
                            )}

                            {activeTab === 'export' && (
                                <div className="space-y-6">
                                    <div className="space-y-1">
                                        <h3 className="text-[14px] font-bold text-zinc-100 tracking-tight">Registry Export</h3>
                                        <p className="text-[11px] text-zinc-500 font-medium">Extract the current state of the identity registry for offline analysis or backup.</p>
                                    </div>

                                    <div className="p-12 border border-zinc-800 bg-zinc-900/20 flex flex-col items-center gap-6">
                                        <div className="w-20 h-20 bg-zinc-800/50 flex items-center justify-center text-zinc-500">
                                            <Download size={40} strokeWidth={1.5} />
                                        </div>
                                        <div className="text-center space-y-1">
                                            <span className="text-[12px] font-bold text-zinc-100">Master Identity Export</span>
                                            <p className="text-[10px] text-zinc-500 font-medium">Generates a CSV manifest containing all established identities, assigned policies, and metadata.</p>
                                        </div>
                                        <Button 
                                            onClick={handleExport}
                                            className="h-10 bg-zinc-200 hover:bg-white text-zinc-950 font-bold text-[11px] px-8 rounded-none shadow-xl active:scale-[0.98]"
                                        >
                                            GENERATE CSV MANIFEST
                                        </Button>
                                    </div>

                                    <div className="grid grid-cols-2 gap-4">
                                        <div className="p-4 bg-zinc-900/40 border border-zinc-800 flex items-center gap-3">
                                            <Activity size={18} className="text-emerald-500" />
                                            <div className="flex flex-col">
                                                <span className="text-[10px] font-bold text-zinc-300 leading-none">Complete Registry</span>
                                                <span className="text-[9px] text-zinc-600 font-medium mt-1 uppercase">Full identity data</span>
                                            </div>
                                        </div>
                                        <div className="p-4 bg-zinc-900/40 border border-zinc-800 flex items-center gap-3">
                                            <AlertCircle size={18} className="text-amber-500" />
                                            <div className="flex flex-col">
                                                <span className="text-[10px] font-bold text-zinc-300 leading-none">Credential Security</span>
                                                <span className="text-[9px] text-zinc-600 font-medium mt-1 uppercase">Passphrases are excluded</span>
                                            </div>
                                        </div>
                                    </div>
                                </div>
                            )}
                        </div>

                        {/* WinBox Style Action Buttons */}
                        <div className="h-[52px] bg-zinc-900 border-t border-zinc-900/80 px-6 flex items-center justify-end gap-2">
                            {activeTab === 'import' && !result && (
                                <>
                                    <Button
                                        onClick={onClose}
                                        disabled={isUploading}
                                        className="h-8 px-4 bg-zinc-800 hover:bg-zinc-700 text-zinc-300 rounded-none font-bold text-[10px] border border-zinc-700/50 transition-all active:scale-95 uppercase"
                                    >
                                        CANCEL
                                    </Button>
                                    <Button
                                        onClick={handleUpload}
                                        disabled={!file || isUploading}
                                        isLoading={isUploading}
                                        className="h-8 px-6 bg-zinc-300 hover:bg-zinc-100 text-zinc-950 rounded-none font-bold text-[10px] border border-zinc-400/50 transition-all shadow-[0_0_15px_rgba(255,255,255,0.05)] active:scale-95 uppercase"
                                    >
                                        START INGESTION
                                    </Button>
                                </>
                            )}
                            {(activeTab !== 'import' || result) && (
                                <Button
                                    onClick={() => {
                                        if (result) {
                                            setResult(null);
                                            setFile(null);
                                        }
                                        onClose();
                                    }}
                                    className="h-8 px-6 bg-zinc-300 hover:bg-zinc-100 text-zinc-950 rounded-none font-bold text-[10px] border border-zinc-400/50 transition-all shadow-[0_0_15px_rgba(255,255,255,0.05)] active:scale-95 uppercase"
                                >
                                    FINISH OPERATIONS
                                </Button>
                            )}
                        </div>
                    </div>
                </div>
            </DialogContent>
        </Dialog>
    );
}
