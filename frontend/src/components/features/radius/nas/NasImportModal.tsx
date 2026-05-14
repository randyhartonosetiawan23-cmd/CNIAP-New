// [2026-05-10] Antigravity
// CHANGE  : Redesigned Batch Node Ingestion into a centered 'WinBox-style' Modal
// REASON  : User feedback: align Import UX with NAS Create/Detail (WinBox style) for consistency
// IMPACT  : NAS Bulk Provisioning flow; improved industrial operational UX
// REF     : WINBOX-UX-REDESIGN, NOC-GRADE-UI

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
    IconCheck as Check,
    IconUpload as Upload,
    IconFileSpreadsheet,
    IconListDetails,
    IconBulb,
    IconX as X,
    IconDownload as Download,
    IconAlertCircle as AlertCircle
} from '@tabler/icons-react';
import { importNasBulk, getNasImportTemplate, exportNasXlsx } from '@/services/radiusApi';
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
        { id: 'import', label: 'Batch Provisioning', icon: <Upload size={14} /> },
        { id: 'templates', label: 'Orchestration Schemas', icon: <IconFileSpreadsheet size={14} /> },
        { id: 'export', label: 'Inventory Export', icon: <Download size={14} /> }
    ];

    return (
        <Dialog open={isOpen} onOpenChange={onClose}>
            <DialogContent className="max-w-4xl bg-surface-0 border-border-strong p-0 overflow-hidden shadow-2xl shadow-black rounded-none [&>button]:hidden">
                <DialogTitle className="sr-only">Infrastructure Orchestration</DialogTitle>
                
                {/* WinBox Title Bar */}
                <div className="bg-surface-1 px-4 py-2.5 flex items-center justify-between border-b border-border-strong select-none">
                    <div className="flex items-center gap-3">
                        <div className="w-6 h-6 flex items-center justify-center bg-primary/10 border border-primary/30 text-primary rounded-[2px] shadow-[0_0_10px_rgba(0,111,255,0.2)]">
                            <Upload size={14} strokeWidth={2.5} />
                        </div>
                        <div className="flex flex-col">
                            <span className="text-[11px] font-black text-zinc-200 tracking-tight uppercase">
                                Infrastructure Orchestration Pipeline
                            </span>
                            <span className="text-[9px] font-bold text-zinc-500 tracking-widest uppercase">
                                Batch Node Registry Maintenance & Data Integrity
                            </span>
                        </div>
                    </div>
                    <div className="flex items-center gap-1">
                        <DialogClose className="hover:bg-rose-500/20 p-1.5 transition-all group rounded-sm border border-transparent hover:border-rose-500/30">
                            <X size={14} strokeWidth={2.5} className="text-zinc-500 group-hover:text-rose-500 transition-colors" />
                        </DialogClose>
                    </div>
                </div>

                <div className="flex h-[580px]">
                    {/* Industrial Zinc Rail */}
                    <div className="w-56 bg-surface-1 border-r border-border-strong p-2 flex flex-col gap-1">
                        {navTabs.map(tab => (
                            <button
                                key={tab.id}
                                onClick={() => {
                                    setActiveTab(tab.id);
                                    if (tab.id !== 'import') {
                                        setResult(null);
                                        setFile(null);
                                    }
                                }}
                                className={cn(
                                    "flex items-center gap-3.5 px-4 py-3.5 text-[10px] font-black transition-all border-l-[3px] uppercase tracking-widest active:scale-[0.98] group",
                                    activeTab === tab.id 
                                        ? "bg-surface-0 border-primary text-white shadow-[0_0_15px_rgba(0,111,255,0.05)]" 
                                        : "border-transparent text-zinc-500 hover:text-zinc-300 hover:bg-surface-highlight"
                                )}
                            >
                                <span className={cn("transition-colors duration-300", activeTab === tab.id ? "text-primary shadow-[0_0_8px_rgba(0,111,255,0.3)]" : "text-zinc-600 group-hover:text-zinc-400")}>
                                    {React.cloneElement(tab.icon as React.ReactElement<{ size?: number; strokeWidth?: number }>, { size: 14, strokeWidth: 2.5 })}
                                </span>
                                {tab.label}
                            </button>
                        ))}
                    </div>

                    {/* Content Area */}
                    <div className="flex-1 flex flex-col bg-surface-0 relative">
                        <div className="flex-1 overflow-y-auto p-10 custom-scrollbar">
                            {activeTab === 'import' && (
                                <div className="space-y-8 animate-in fade-in duration-500">
                                    {!result ? (
                                        <>
                                            <div className="space-y-2">
                                                <h3 className="text-[12px] font-black text-zinc-100 tracking-widest uppercase">Batch Provisioning Protocol</h3>
                                                <p className="text-[11px] text-zinc-500 font-bold tracking-tight">Upload infrastructure manifests in CSV or XLSX format for automated node registry expansion.</p>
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
                                                    "relative group cursor-pointer border-2 border-dashed transition-all p-16 flex flex-col items-center gap-6",
                                                    file ? "border-emerald-500/40 bg-emerald-500/5 shadow-[0_0_20px_rgba(16,185,129,0.05)]" : 
                                                    isDragging ? "border-primary/50 bg-primary/5 shadow-[0_0_20px_rgba(0,111,255,0.05)]" :
                                                    "border-border-strong bg-surface-1/50 hover:bg-surface-highlight hover:border-zinc-700"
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
                                                    "w-20 h-20 rounded-none flex items-center justify-center transition-all duration-500 group-hover:scale-110",
                                                    file ? "bg-emerald-500/20 text-emerald-500 shadow-[0_0_15px_rgba(16,185,129,0.3)]" : "bg-surface-0 text-zinc-700 group-hover:text-zinc-500 border border-border-strong"
                                                )}>
                                                    {file ? <Check size={32} strokeWidth={2.5} /> : <Upload size={32} strokeWidth={1} />}
                                                </div>

                                                <div className="flex flex-col items-center text-center gap-2">
                                                    <span className={cn(
                                                        "text-[12px] font-black tracking-tight transition-colors",
                                                        file ? "text-emerald-400" : "text-zinc-100"
                                                    )}>
                                                        {file ? file.name : "SYNCHRONIZE MANIFEST FILE"}
                                                    </span>
                                                    <span className="text-[10px] text-zinc-500 font-black tracking-widest uppercase opacity-60">
                                                        {file 
                                                            ? `READY_FOR_INGESTION (${(file.size / 1024).toFixed(1)} KB)`
                                                            : "DRAG_AND_DROP OR CLICK_TO_BROWSE"
                                                        }
                                                    </span>
                                                </div>
                                            </div>

                                            <div className="p-6 bg-surface-1/50 border border-border-strong">
                                                <div className="flex items-center gap-5 group/cb cursor-pointer">
                                                    <Checkbox
                                                        id="skip-duplicates"
                                                        checked={skipDuplicates}
                                                        onCheckedChange={(val) => setSkipDuplicates(!!val)}
                                                        className="w-5 h-5 border-border data-[state=checked]:bg-primary data-[state=checked]:border-primary rounded-sm transition-all"
                                                    />
                                                    <div className="flex flex-col">
                                                        <Label htmlFor="skip-duplicates" className="text-[11px] font-black text-zinc-200 cursor-pointer uppercase tracking-widest">
                                                            Integrity protection policy
                                                        </Label>
                                                        <span className="text-[9px] text-zinc-500 font-bold tracking-tight mt-0.5">Automated conflict resolution: Skip existing infrastructure records</span>
                                                    </div>
                                                </div>
                                            </div>
                                        </>
                                    ) : (
                                        <div className="animate-in fade-in slide-in-from-bottom-4 duration-500">
                                            <div className="border border-border-strong bg-surface-1 shadow-panel-strong overflow-hidden">
                                                <div className="px-8 py-5 border-b border-border-strong bg-surface-highlight/50 flex items-center justify-between">
                                                    <div className="flex flex-col">
                                                        <span className="text-[11px] font-black text-zinc-100 uppercase tracking-widest">Provisioning Report</span>
                                                        <span className="text-[9px] text-zinc-500 font-bold uppercase tracking-tighter">Sequence Log / Operational Audit</span>
                                                    </div>
                                                    <div className="flex items-center gap-2 px-3 py-1 bg-surface-0 border border-border-strong rounded-[2px]">
                                                        <div className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse shadow-[0_0_8px_rgba(16,185,129,0.5)]" />
                                                        <span className="text-[9px] font-black text-zinc-400 uppercase tracking-widest">v1.2_STABLE</span>
                                                    </div>
                                                </div>
                                                <div className="grid grid-cols-4 divide-x divide-border-strong">
                                                    <div className="p-8 flex flex-col items-center gap-3 bg-surface-highlight/10">
                                                        <span className="text-[9px] font-black text-zinc-500 uppercase tracking-widest">Total</span>
                                                        <span className="text-2xl font-black text-zinc-100 tabular-nums tracking-tighter">{result.total_rows}</span>
                                                    </div>
                                                    <div className="p-8 flex flex-col items-center gap-3 bg-emerald-500/5">
                                                        <span className="text-[9px] font-black text-emerald-500 uppercase tracking-widest">Provisioned</span>
                                                        <span className="text-2xl font-black text-emerald-500 tabular-nums tracking-tighter">{result.created}</span>
                                                    </div>
                                                    <div className="p-8 flex flex-col items-center gap-3">
                                                        <span className="text-[9px] font-black text-zinc-500 uppercase tracking-widest">Skipped</span>
                                                        <span className="text-2xl font-black text-zinc-400 tabular-nums tracking-tighter">{result.skipped}</span>
                                                    </div>
                                                    <div className="p-8 flex flex-col items-center gap-3 bg-rose-500/5">
                                                        <span className="text-[9px] font-black text-rose-500 uppercase tracking-widest">Exceptions</span>
                                                        <span className="text-2xl font-black text-rose-500 tabular-nums tracking-tighter">{result.failed}</span>
                                                    </div>
                                                </div>

                                                {result.errors.length > 0 && (
                                                    <div className="border-t border-border-strong">
                                                        <div className="max-h-[220px] overflow-y-auto custom-scrollbar">
                                                            <table className="w-full text-left">
                                                                <thead className="bg-surface-highlight/50 border-b border-border-strong sticky top-0 z-10 backdrop-blur-md">
                                                                    <tr>
                                                                        <th className="px-8 py-3 text-[9px] font-black text-zinc-500 uppercase tracking-widest">Row_ID</th>
                                                                        <th className="px-8 py-3 text-[9px] font-black text-zinc-500 uppercase tracking-widest">Asset_Logic</th>
                                                                        <th className="px-8 py-3 text-[9px] font-black text-zinc-500 uppercase tracking-widest">Stack_Exception</th>
                                                                    </tr>
                                                                </thead>
                                                                <tbody className="divide-y divide-border-strong/50">
                                                                    {result.errors.map((err, i) => (
                                                                        <tr key={i} className="hover:bg-rose-500/5 transition-colors group/row">
                                                                            <td className="px-8 py-3.5 text-[10px] font-black text-zinc-600 tabular-nums">#{err.row.toString().padStart(3, '0')}</td>
                                                                            <td className="px-8 py-3.5 text-[10px] font-black text-rose-200 tracking-tight uppercase">{err.nasname}</td>
                                                                            <td className="px-8 py-3.5 text-[10px] text-rose-500 font-bold tracking-tight leading-relaxed">{err.error}</td>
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
                                <div className="space-y-8 animate-in fade-in duration-500">
                                    <div className="space-y-2">
                                        <h3 className="text-[12px] font-black text-zinc-100 tracking-widest uppercase">Provisioning Schemas</h3>
                                        <p className="text-[11px] text-zinc-500 font-bold tracking-tight">Standardized manifest templates for precise infrastructure ingestion.</p>
                                    </div>

                                    <div className="grid grid-cols-2 gap-6">
                                        <button 
                                            onClick={() => handleDownloadTemplate('xlsx')}
                                            className="p-8 bg-surface-1/50 border border-border-strong hover:border-emerald-500/40 hover:bg-surface-highlight transition-all flex flex-col items-center gap-5 group active:scale-[0.98]"
                                        >
                                            <div className="w-14 h-14 bg-surface-0 flex items-center justify-center text-zinc-600 group-hover:text-emerald-500 group-hover:bg-emerald-500/10 border border-border-strong group-hover:border-emerald-500/30 transition-all duration-500 rounded-sm">
                                                <IconFileSpreadsheet size={28} strokeWidth={1.5} />
                                            </div>
                                            <div className="flex flex-col items-center gap-1">
                                                <span className="text-[11px] font-black text-zinc-100 tracking-widest uppercase">Excel Registry (.xlsx)</span>
                                                <span className="text-[9px] text-zinc-500 font-bold uppercase tracking-tighter">Recommended High-Density Manifest</span>
                                            </div>
                                        </button>
                                        <button 
                                            onClick={() => handleDownloadTemplate('csv')}
                                            className="p-8 bg-surface-1/50 border border-border-strong hover:border-amber-500/40 hover:bg-surface-highlight transition-all flex flex-col items-center gap-5 group active:scale-[0.98]"
                                        >
                                            <div className="w-14 h-14 bg-surface-0 flex items-center justify-center text-zinc-600 group-hover:text-amber-500 group-hover:bg-amber-500/10 border border-border-strong group-hover:border-amber-500/30 transition-all duration-500 rounded-sm">
                                                <IconListDetails size={28} strokeWidth={1.5} />
                                            </div>
                                            <div className="flex flex-col items-center gap-1">
                                                <span className="text-[11px] font-black text-zinc-100 tracking-widest uppercase">Legacy Flatfile (.csv)</span>
                                                <span className="text-[9px] text-zinc-500 font-bold uppercase tracking-tighter">Standard Interoperable Interchange</span>
                                            </div>
                                        </button>
                                    </div>

                                    <div className="p-6 bg-primary/5 border border-primary/20 flex gap-5">
                                        <div className="w-10 h-10 rounded-full bg-primary/10 flex items-center justify-center shrink-0 border border-primary/20 shadow-[0_0_15px_rgba(0,111,255,0.1)]">
                                            <IconBulb size={18} strokeWidth={2.5} className="text-primary" />
                                        </div>
                                        <div className="flex flex-col gap-1.5">
                                            <span className="text-[10px] font-black text-primary tracking-widest uppercase">Operational intelligence</span>
                                            <p className="text-[11px] text-zinc-500 font-bold leading-relaxed tracking-tight">
                                                Manifest validation ensures zero-collision routing. All shared secrets are encrypted at rest upon sequence commit. Manual vendor overrides should only be used for unlisted generic RADIUS clients.
                                            </p>
                                        </div>
                                    </div>
                                </div>
                            )}

                            {activeTab === 'export' && (
                                <div className="space-y-8 animate-in fade-in duration-500">
                                    <div className="space-y-2">
                                        <h3 className="text-[12px] font-black text-zinc-100 tracking-widest uppercase">Master Registry Export</h3>
                                        <p className="text-[11px] text-zinc-500 font-bold tracking-tight">Extract the global state of the infrastructure registry for audit trails and disaster recovery.</p>
                                    </div>

                                    <div className="p-16 border border-border-strong bg-surface-1/30 flex flex-col items-center gap-8 shadow-inner">
                                        <div className="w-24 h-24 bg-surface-1 border border-border-strong flex items-center justify-center text-zinc-700 shadow-panel-soft">
                                            <Download size={44} strokeWidth={1} className="animate-pulse" />
                                        </div>
                                        <div className="text-center space-y-2">
                                            <span className="text-[13px] font-black text-zinc-100 uppercase tracking-widest">Global Registry Snapshot</span>
                                            <p className="text-[10px] text-zinc-500 font-bold uppercase tracking-tighter max-w-[420px] leading-relaxed">
                                                Generates a high-fidelity XLSX manifest containing all registered nodes, operational configurations, and physical deployment telemetry.
                                            </p>
                                        </div>
                                        <Button 
                                            onClick={handleExport}
                                            className="h-12 bg-zinc-200 hover:bg-white text-zinc-950 font-black text-[11px] px-12 rounded-none shadow-[0_0_25px_rgba(255,255,255,0.1)] uppercase tracking-widest transition-all active:scale-95 border border-transparent"
                                        >
                                            Initiate Global Export
                                        </Button>
                                    </div>

                                    <div className="grid grid-cols-2 gap-6">
                                        <div className="p-5 bg-surface-1 border border-border-strong flex items-center gap-4 group/box transition-all hover:bg-surface-highlight">
                                            <div className="w-8 h-8 rounded-full bg-emerald-500/10 flex items-center justify-center border border-emerald-500/20 group-hover/box:shadow-[0_0_10px_rgba(16,185,129,0.2)] transition-all">
                                                <Check size={16} strokeWidth={2.5} className="text-emerald-500" />
                                            </div>
                                            <div className="flex flex-col gap-0.5">
                                                <span className="text-[10px] font-black text-zinc-200 uppercase tracking-widest">Telemetry Inclusion</span>
                                                <span className="text-[9px] text-zinc-600 font-bold uppercase tracking-tighter">Full historical state logs</span>
                                            </div>
                                        </div>
                                        <div className="p-5 bg-surface-1 border border-border-strong flex items-center gap-4 group/box transition-all hover:bg-surface-highlight">
                                            <div className="w-8 h-8 rounded-full bg-rose-500/10 flex items-center justify-center border border-rose-500/20 group-hover/box:shadow-[0_0_10px_rgba(244,63,94,0.2)] transition-all">
                                                <AlertCircle size={16} strokeWidth={2.5} className="text-rose-500" />
                                            </div>
                                            <div className="flex flex-col gap-0.5">
                                                <span className="text-[10px] font-black text-zinc-200 uppercase tracking-widest">Secret Sanitization</span>
                                                <span className="text-[9px] text-zinc-600 font-bold uppercase tracking-tighter">Sensitive secrets are masked</span>
                                            </div>
                                        </div>
                                    </div>
                                </div>
                            )}
                        </div>

                        {/* WinBox Style Action Buttons */}
                        <div className="h-[64px] bg-surface-1 border-t border-border-strong px-10 flex items-center justify-end gap-3 shadow-panel-strong">
                            {activeTab === 'import' && !result && (
                                <>
                                    <Button
                                        onClick={onClose}
                                        disabled={isUploading}
                                        className="h-10 px-6 bg-surface-1 hover:bg-surface-highlight text-zinc-400 hover:text-zinc-100 rounded-none font-black text-[11px] border border-border-strong transition-all uppercase tracking-widest"
                                    >
                                        Abort
                                    </Button>
                                    <Button
                                        onClick={handleUpload}
                                        disabled={!file || isUploading}
                                        isLoading={isUploading}
                                        className="h-10 px-10 bg-zinc-200 hover:bg-white text-zinc-950 rounded-none font-black text-[11px] border border-transparent transition-all shadow-[0_0_20px_rgba(255,255,255,0.1)] active:scale-95 uppercase tracking-widest"
                                    >
                                        Commit Ingestion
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
                                    className="h-10 px-10 bg-zinc-200 hover:bg-white text-zinc-950 rounded-none font-black text-[11px] border border-transparent transition-all shadow-[0_0_20px_rgba(255,255,255,0.1)] active:scale-95 uppercase tracking-widest"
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
