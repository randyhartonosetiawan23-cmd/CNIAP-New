// [2026-05-17] engineer@sistem.id
// CHANGE  : Standardized border radius of modal dialogs, inputs, checkboxes, panels, buttons, and badges from rounded-sm/rounded-t-sm to rounded/rounded-t.
// REASON  : Satisfy "coba ke 2" (attempt 2 / round 2) design request for 4px level 2 rounding.
// IMPACT  : NAS operational view, forms, detail views, and bulk actions.
// REF     : BORDER-RADIUS-HARMONIZATION-2

// [2026-05-17] engineer@sistem.id
// CHANGE  : Swapped clashing icons for unique Carbon icons (Catalog, List, BareMetalServer) and optimized padding from p-8 to p-6.
// REASON  : Avoid clashing with the sidebar navigation icons and establish total structural symmetry with NasDetailModal/NasRegistrationModal.
// IMPACT  : Bulk import and export modal tabs, dropzones, template actions, and content padding.
// REF     : ICON-UNIQUENESS-STEALTH

"use client";

import React, { useState, useRef } from 'react';
import {
    Dialog,
    DialogContent,
    DialogClose,
    DialogTitle,
} from "@/components/ui/Dialog";
import { Button } from '@/components/ui/Button';
import { Checkbox } from "@/components/ui/Checkbox";
import { Label } from "@/components/ui/Label";
import {
    Checkmark,
    Catalog,
    BareMetalServer,
    List,
    Idea,
    Close,
    Download,
    Warning
} from '@carbon/icons-react';
import { importNasBulk, getNasImportTemplate, exportNasXlsx } from '@/services/radius-api';
import { useToast } from '@/context/ToastContext';
import { cn } from '@/lib/utils';
import { useTabs } from '@/components/ui/Tabs';

interface NasImportModalProps {
    isOpen: boolean;
    onClose: () => void;
    onSuccess: () => void;
}

interface ImportResult {
    total_rows: number;
    created: number;
    skipped: number;
    failed: number;
    errors: Array<{ row: number; nasname: string; error: string }>;
}

export function NasImportModal({ isOpen, onClose, onSuccess }: NasImportModalProps) {
    const [file, setFile] = useState<File | null>(null);
    const [isUploading, setIsUploading] = useState(false);
    const [skipDuplicates, setSkipDuplicates] = useState(true);
    const [result, setResult] = useState<ImportResult | null>(null);
    const [isDragging, setIsDragging] = useState(false);
    const { activeTab, setActiveTab } = useTabs('import');
    const [prevIsOpen, setPrevIsOpen] = useState(isOpen);
    const fileInputRef = useRef<HTMLInputElement>(null);
    const { showSuccess, showError, showInfo } = useToast();

    // Reset when modal opens or closes
    if (isOpen && !prevIsOpen) {
        setPrevIsOpen(true);
        setFile(null);
        setResult(null);
        setIsDragging(false);
        setActiveTab('import');
    } else if (!isOpen && prevIsOpen) {
        setPrevIsOpen(false);
        setFile(null);
        setResult(null);
        setIsDragging(false);
        setActiveTab('import');
    }

    const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        const selectedFile = e.target.files?.[0];
        if (!selectedFile) return;

        const isCSV = selectedFile.name.endsWith('.csv');
        const isXLSX = selectedFile.name.endsWith('.xlsx');

        if (isCSV || isXLSX) {
            setFile(selectedFile);
            setResult(null);
        } else {
            showError('Invalid Format', 'Please upload a valid CSV or XLSX manifest.');
        }
    };

    const handleUpload = async () => {
        if (!file) return;

        setIsUploading(true);
        try {
            const data = await importNasBulk(file, skipDuplicates);

            setResult(data);
            if (data.created > 0) {
                showSuccess('Ingestion Successful', `Successfully provisioned ${data.created} assets.`);
                onSuccess();
            } else if (data.errors.length > 0) {
                showError('Ingestion Exceptions', 'Import completed with critical exceptions.');
            } else if (data.skipped > 0) {
                showInfo('Manifest Processed', `Processed file. ${data.skipped} items were skipped (duplicates).`);
            }
        } catch (err) {
            showError('Provisioning Failed', (err as Error).message || 'Failed to process infrastructure manifest.');
        } finally {
            setIsUploading(false);
        }
    };

    const handleDownloadTemplate = (format: 'csv' | 'xlsx') => {
        getNasImportTemplate(format).catch(() => showError('Template Error', 'Failed to retrieve template manifest.'));
    };

    const handleExport = async () => {
        try {
            await exportNasXlsx();
            showSuccess('Export Successful', 'Infrastructure registry exported to XLSX.');
        } catch {
            showError('Export Failed', 'Failed to generate infrastructure export.');
        }
    };

    const navTabs = [
        { id: 'import', label: 'Bulk Import', icon: <Catalog size={14} /> },
        { id: 'templates', label: 'Import Templates', icon: <List size={14} /> },
        { id: 'export', label: 'Registry Export', icon: <Download size={14} /> }
    ];

    return (
        <Dialog open={isOpen} onOpenChange={onClose}>
            <DialogContent className="max-w-4xl bg-[#0c0c0e] border-zinc-900 p-0 overflow-hidden shadow-2xl shadow-black rounded [&>button]:hidden">
                <DialogTitle className="sr-only">Infrastructure Orchestration</DialogTitle>
                
                {/* WinBox Title Bar */}
                <div className="bg-[#1a1a1e] px-4 py-2 flex items-center justify-between border-b border-zinc-900 select-none">
                    <div className="flex items-center gap-2">
                        <div className="w-5 h-5 bg-zinc-800 flex items-center justify-center text-zinc-400 rounded-[2px] border border-zinc-700/50 shadow-inner">
                            <BareMetalServer size={14} className="stroke-[2.5px]" />
                        </div>
                        <span className="text-[11px] font-bold text-zinc-300 tracking-tight">
                            NAS Registry Maintenance: Bulk Import
                        </span>
                    </div>
                    <div className="flex items-center gap-1">
                        <DialogClose className="hover:bg-rose-500/20 p-1 transition-colors group">
                            <Close size={14} className="text-zinc-400 group-hover:text-rose-500" />
                        </DialogClose>
                    </div>
                </div>

                <div className="flex flex-col h-[540px] max-h-[calc(90vh-40px)]">
                    {/* Top Tab Bar - Perfectly consistent with NasDetailModal */}
                    <div className="bg-[#0c0c0e] border-b border-zinc-900 px-4 py-2 flex items-center gap-1.5 overflow-x-auto custom-scrollbar shrink-0 shadow-sm z-10 select-none">
                        {navTabs.map(tab => (
                            <button
                                key={tab.id}
                                type="button"
                                onClick={() => {
                                    setActiveTab(tab.id);
                                    if (tab.id !== 'import') {
                                        setResult(null);
                                        setFile(null); // reset file when leaving import tab
                                    }
                                }}
                                className={cn(
                                    "flex items-center gap-2.5 px-3.5 py-1.5 text-[11.5px] font-semibold tracking-tight transition-all rounded-md shrink-0 active:scale-[0.98]",
                                    activeTab === tab.id
                                        ? "bg-zinc-800/80 border border-zinc-700/50 text-zinc-100"
                                        : "border border-transparent text-zinc-500 hover:text-zinc-200 hover:bg-zinc-900/50"
                                )}
                            >
                                <span className={cn("transition-colors", activeTab === tab.id ? "text-sky-500" : "text-zinc-600")}>
                                    {React.cloneElement(tab.icon as React.ReactElement<{ size?: number; stroke?: number }>, { size: 12 })}
                                </span>
                                {tab.label}
                            </button>
                        ))}
                    </div>

                    {/* Content Area */}
                    <div className="flex-1 bg-zinc-950 flex flex-col overflow-hidden relative">
                        <div className="flex-1 overflow-y-auto p-6 custom-scrollbar">
                            {activeTab === 'import' && (
                                <div className="space-y-6">
                                    {!result ? (
                                        <>
                                            <div className="space-y-1">
                                                <h3 className="text-[14px] font-bold text-zinc-100 tracking-tight">Bulk Asset Ingestion</h3>
                                                <p className="text-[11px] text-zinc-500 font-medium">Upload infrastructure manifests in CSV or XLSX format for automated registry updates.</p>
                                            </div>

                                            <div
                                                onClick={() => fileInputRef.current?.click()}
                                                onDragOver={(e) => { e.preventDefault(); setIsDragging(true); }}
                                                onDragEnter={(e) => { e.preventDefault(); setIsDragging(true); }}
                                                onDragLeave={(e) => { e.preventDefault(); setIsDragging(false); }}
                                                onDrop={(e) => {
                                                    e.preventDefault();
                                                    setIsDragging(false);
                                                    const droppedFile = e.dataTransfer.files?.[0];
                                                    if (!droppedFile) return;
                                                    const isCSV = droppedFile.name.endsWith('.csv');
                                                    const isXLSX = droppedFile.name.endsWith('.xlsx');
                                                    if (isCSV || isXLSX) {
                                                        setFile(droppedFile);
                                                        setResult(null);
                                                    } else {
                                                        showError('Invalid Format', 'Please upload a valid CSV or XLSX manifest.');
                                                    }
                                                }}
                                                className={cn(
                                                    "relative group cursor-pointer border-2 border-dashed transition-all p-12 flex flex-col items-center gap-4",
                                                    file ? "border-emerald-500/30 bg-emerald-500/5" : 
                                                    isDragging ? "border-blue-500/50 bg-blue-500/5" :
                                                    "border-zinc-800 bg-zinc-900/20 hover:bg-zinc-900/40 hover:border-zinc-700"
                                                )}
                                            >
                                                <input
                                                    type="file"
                                                    ref={fileInputRef}
                                                    onChange={handleFileChange}
                                                    accept=".csv,.xlsx"
                                                    className="hidden"
                                                />
                                                
                                                <div className={cn(
                                                    "w-16 h-16 rounded flex items-center justify-center transition-transform group-hover:scale-110",
                                                    file ? "bg-emerald-500/20 text-emerald-500" : "bg-zinc-900 text-zinc-500"
                                                )}>
                                                     {file ? <Checkmark className="w-8 h-8" /> : <Catalog className="w-8 h-8" />}
                                                </div>

                                                <div className="flex flex-col items-center text-center gap-1">
                                                    <span className="text-[12px] font-bold text-zinc-100">
                                                        {file ? file.name : "Select infrastructure manifest"}
                                                    </span>
                                                    <span className="text-[10px] text-zinc-500 font-medium max-w-[240px]">
                                                        {file 
                                                            ? `Ready for ingestion (${(file.size / 1024).toFixed(1)} KB)`
                                                            : "Drag and drop or browse for CSV/XLSX assets file"
                                                        }
                                                    </span>
                                                </div>
                                            </div>

                                            <div className="p-4 bg-zinc-900/50 border border-zinc-800 space-y-4">
                                                <div className="flex items-center gap-4">
                                                    <Checkbox
                                                        id="skip-duplicates"
                                                        checked={skipDuplicates}
                                                        onCheckedChange={(val) => setSkipDuplicates(!!val)}
                                                        className="border-zinc-700 data-[state=checked]:bg-zinc-300 data-[state=checked]:border-zinc-300 rounded"
                                                    />
                                                    <div className="flex flex-col">
                                                        <Label htmlFor="skip-duplicates" className="text-[11px] font-bold text-zinc-100 cursor-pointer">
                                                            Integrity protection policy
                                                        </Label>
                                                        <span className="text-[9px] text-zinc-500 font-medium leading-none mt-1">Skip infrastructure records that already exist in the registry</span>
                                                    </div>
                                                </div>
                                            </div>
                                        </>
                                    ) : (
                                        <div className="animate-in fade-in slide-in-from-bottom-2 duration-300">
                                            <div className="border border-zinc-800 bg-zinc-900/20 overflow-hidden shadow-2xl">
                                                <div className="px-6 py-4 border-b border-zinc-800 bg-zinc-900/50 flex items-center justify-between">
                                                    <span className="text-[11px] font-bold text-zinc-100">Provisioning Report</span>
                                                    <span className="text-[10px] font-bold text-zinc-500 tracking-tight">v1.0-stable</span>
                                                </div>
                                                <div className="grid grid-cols-4 divide-x divide-zinc-800">
                                                    <div className="p-6 flex flex-col items-center gap-2">
                                                        <span className="text-[10px] font-bold text-zinc-500">Total</span>
                                                        <span className="text-xl font-mono font-bold text-zinc-100">{result.total_rows}</span>
                                                    </div>
                                                    <div className="p-6 flex flex-col items-center gap-2">
                                                        <span className="text-[10px] font-bold text-emerald-500">Active</span>
                                                        <span className="text-xl font-mono font-bold text-emerald-500">{result.created}</span>
                                                    </div>
                                                    <div className="p-6 flex flex-col items-center gap-2">
                                                        <span className="text-[10px] font-bold text-zinc-500">Skipped</span>
                                                        <span className="text-xl font-mono font-bold text-zinc-300">{result.skipped}</span>
                                                    </div>
                                                    <div className="p-6 flex flex-col items-center gap-2">
                                                        <span className="text-[10px] font-bold text-rose-500">Failed</span>
                                                        <span className="text-xl font-mono font-bold text-rose-500">{result.failed}</span>
                                                    </div>
                                                </div>

                                                {result.errors.length > 0 && (
                                                    <div className="border-t border-zinc-800">
                                                        <div className="max-h-[200px] overflow-y-auto custom-scrollbar">
                                                            <table className="w-full text-left">
                                                                <thead className="bg-zinc-900/50 border-b border-zinc-800 sticky top-0 z-10">
                                                                    <tr>
                                                                        <th className="px-6 py-2 text-[9px] font-bold text-zinc-500">Row</th>
                                                                        <th className="px-6 py-2 text-[9px] font-bold text-zinc-500">Asset</th>
                                                                        <th className="px-6 py-2 text-[9px] font-bold text-zinc-500">Exception detail</th>
                                                                    </tr>
                                                                </thead>
                                                                <tbody className="divide-y divide-zinc-800/50">
                                                                    {result.errors.map((err, i) => (
                                                                        <tr key={i} className="hover:bg-rose-500/5 transition-colors">
                                                                            <td className="px-6 py-2.5 text-[10px] font-mono text-zinc-500">#{err.row}</td>
                                                                            <td className="px-6 py-2.5 text-[10px] font-bold text-rose-200">{err.nasname}</td>
                                                                            <td className="px-6 py-2.5 text-[10px] text-rose-500 font-medium">{err.error}</td>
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
                                        <h3 className="text-[14px] font-bold text-zinc-100 tracking-tight">Import Templates</h3>
                                        <p className="text-[11px] text-zinc-500 font-medium">Download standardized schemas to ensure error-free infrastructure ingestion.</p>
                                    </div>

                                    <div className="grid grid-cols-2 gap-4">
                                        <button 
                                            onClick={() => handleDownloadTemplate('xlsx')}
                                            className="p-6 bg-zinc-900/40 border border-zinc-800 hover:border-zinc-700 transition-all flex flex-col items-center gap-3 group"
                                        >
                                            <div className="w-12 h-12 bg-zinc-800 flex items-center justify-center text-zinc-400 group-hover:text-emerald-400 transition-colors">
                                                <List size={24} />
                                            </div>
                                            <div className="flex flex-col items-center">
                                                <span className="text-[11px] font-bold text-zinc-100">Microsoft Excel (.xlsx)</span>
                                                <span className="text-[9px] text-zinc-500 font-medium mt-1">Recommended for high-density data</span>
                                            </div>
                                        </button>
                                        <button 
                                            onClick={() => handleDownloadTemplate('csv')}
                                            className="p-6 bg-zinc-900/40 border border-zinc-800 hover:border-zinc-700 transition-all flex flex-col items-center gap-3 group"
                                        >
                                            <div className="w-12 h-12 bg-zinc-800 flex items-center justify-center text-zinc-400 group-hover:text-amber-400 transition-colors">
                                                <List size={24} />
                                            </div>
                                            <div className="flex flex-col items-center">
                                                <span className="text-[11px] font-bold text-zinc-100">Comma Separated Values (.csv)</span>
                                                <span className="text-[9px] text-zinc-500 font-medium mt-1">Standard industrial interchange format</span>
                                            </div>
                                        </button>
                                    </div>

                                    <div className="p-5 bg-primary/5 border border-primary/10 flex gap-4">
                                        <div className="p-2 bg-primary/10 h-fit">
                                            <Idea className="w-4 h-4 text-primary" />
                                        </div>
                                        <div className="space-y-1">
                                            <span className="text-[11px] font-bold text-primary/90">Operational guidance</span>
                                            <p className="text-[10px] text-zinc-500 leading-relaxed">
                                                Always validate IP addresses and shared secrets before ingestion. The registry enforces unique constraints on NAS IP addresses to prevent routing conflicts.
                                            </p>
                                        </div>
                                    </div>
                                </div>
                            )}

                            {activeTab === 'export' && (
                                <div className="space-y-6">
                                    <div className="space-y-1">
                                        <h3 className="text-[14px] font-bold text-zinc-100 tracking-tight">Registry Export</h3>
                                        <p className="text-[11px] text-zinc-500 font-medium">Extract the current state of the infrastructure registry for offline analysis or backup.</p>
                                    </div>

                                    <div className="p-12 border border-zinc-800 bg-zinc-900/20 flex flex-col items-center gap-6">
                                        <div className="w-20 h-20 bg-zinc-800/50 flex items-center justify-center text-zinc-500">
                                            <Download size={40} strokeWidth={1.5} />
                                        </div>
                                        <div className="text-center space-y-1">
                                            <span className="text-[12px] font-bold text-zinc-100">Master registry export</span>
                                            <p className="text-[10px] text-zinc-500 font-medium">Generates a high-fidelity XLSX manifest containing all registered nodes, configurations, and monitoring parameters.</p>
                                        </div>
                                        <Button 
                                            onClick={handleExport}
                                            className="h-10 bg-zinc-200 hover:bg-white text-zinc-950 font-bold text-[11px] px-8 rounded shadow-xl"
                                        >
                                            Generate XLSX Manifest
                                        </Button>
                                    </div>

                                    <div className="grid grid-cols-2 gap-4">
                                        <div className="p-4 bg-zinc-900/40 border border-zinc-800 flex items-center gap-3">
                                            <Checkmark size={18} className="text-emerald-500" />
                                            <div className="flex flex-col">
                                                <span className="text-[10px] font-bold text-zinc-300 leading-none">Telemetry Included</span>
                                                <span className="text-[9px] text-zinc-600 font-medium mt-1">Health & performance logs</span>
                                            </div>
                                        </div>
                                        <div className="p-4 bg-zinc-900/40 border border-zinc-800 flex items-center gap-3">
                                            <Warning size={18} className="text-rose-500" />
                                            <div className="flex flex-col">
                                                <span className="text-[10px] font-bold text-zinc-300 leading-none">Security Masking</span>
                                                <span className="text-[9px] text-zinc-600 font-medium mt-1">Secrets are masked by default</span>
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
                                        className="h-8 px-4 bg-zinc-800 hover:bg-zinc-700 text-zinc-300 rounded font-bold text-[10px] border border-zinc-700/50 transition-all"
                                    >
                                        Cancel
                                    </Button>
                                    <Button
                                        onClick={handleUpload}
                                        disabled={!file || isUploading}
                                        isLoading={isUploading}
                                        className="h-8 px-6 bg-zinc-300 hover:bg-white text-zinc-950 rounded font-bold text-[10px] border border-zinc-400/50 transition-all shadow-[0_0_15px_rgba(255,255,255,0.05)]"
                                    >
                                        Execute Import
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
                                    className="h-8 px-6 bg-zinc-300 hover:bg-zinc-100 text-zinc-950 rounded font-bold text-[10px] border border-zinc-400/50 transition-all shadow-[0_0_15px_rgba(255,255,255,0.05)]"
                                >
                                    Finish Operations
                                </Button>
                            )}
                        </div>
                    </div>
                </div>
            </DialogContent>
        </Dialog>
    );
}
