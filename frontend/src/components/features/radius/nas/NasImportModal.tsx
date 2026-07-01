// [2026-05-18] engineer@sistem.id
// CHANGE  : Polished borders to border-zinc-800/80 globally, brightened template buttons with hover:border-zinc-500, improved guidelines readability to text-[9.5px], and standardized action button fonts to text-[11px] for premium high-fidelity finish.
// REASON  : Satisfies user request to polish the import component to make it look even neater and highly refined.
// IMPACT  : NAS bulk asset import modal, template actions, and layout behavior.
// REF     : NAS-IMPORT-MODAL-POLISH

// [2026-05-18] engineer@sistem.id
// CHANGE  : Combined Bulk Import and Import Templates tabs into a highly compact, side-by-side 2-column layout in a single tab. Harmonized top tab header design to folder-tab geometry for total visual consistency. Brightened the dashed dropzone border colors.
// REASON  : Satisfies user requests for UI/UX consistency, tab consolidation, layout compactness, and brighter dashed borders.
// IMPACT  : NAS bulk asset import modal, template actions, and layout behavior.
// REF     : NAS-IMPORT-MODAL-COMPACT-REDESIGN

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

// [2026-05-18] engineer@sistem.id
// CHANGE  : Aligned NasImportModal sizing to max-w-2xl and overhauled Templates/Export tabs with flat industrial styling.
// REASON  : Satisfies user request for adjusted import/export page design, scroll clearances, and standardized modal widths.
// IMPACT  : Bulk import/export operations modal layout, template download views, export layouts, and padding.
// REF     : NAS-MODAL-STANDARDIZATION-EXPORT-REDESIGN

// [2026-05-25] Codex
// CHANGE  : Moved import modal reset logic into an effect and tightened the import/export result surface.
// REASON  : Prevent render-phase state updates and make the import workflow easier to follow after upload.
// IMPACT  : NasImportModal initialization, result reporting, and footer actions.
// REF     : NAS-IMPORT-MODAL-POLISH-2026-05-25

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
    DocumentImport as Import,
    DocumentExport as Export,
    BareMetalServer,
    List,
    Idea,
    Close,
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
    const fileInputRef = useRef<HTMLInputElement>(null);
    const { showSuccess, showError, showInfo } = useToast();

    /* eslint-disable react-hooks/set-state-in-effect */
    React.useEffect(() => {
        if (!isOpen) return;
        setFile(null);
        setResult(null);
        setIsDragging(false);
        setActiveTab('import');
    }, [isOpen, setActiveTab]);
    /* eslint-enable react-hooks/set-state-in-effect */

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
        { id: 'import', label: 'Bulk Import', icon: <Import size={14} /> },
        { id: 'export', label: 'Registry Export', icon: <Export size={14} /> }
    ];

    return (
        <Dialog open={isOpen} onOpenChange={onClose}>
            <DialogContent className="w-full max-w-2xl sm:max-w-2xl mx-auto max-h-screen overflow-hidden rounded-none sm:rounded border border-zinc-800/80 bg-[#0c0c0e] p-0 shadow-lg shadow-black/60 duration-150 data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=open]:fade-in-0 data-[state=closed]:fade-out-0 data-[state=open]:zoom-in-100 data-[state=closed]:zoom-out-100 data-[state=open]:slide-in-from-top-1/2 data-[state=open]:slide-in-from-left-1/2 data-[state=closed]:slide-out-to-top-1/2 data-[state=closed]:slide-out-to-left-1/2 [&>button]:hidden sm:my-8 sm:max-h-[90vh]">
                <DialogTitle className="sr-only">Infrastructure Orchestration</DialogTitle>
                
                {/* WinBox Title Bar */}
                <div className="flex items-center justify-between border-b border-zinc-900 bg-[#17171b] px-4 py-2 select-none">
                    <div className="flex items-center gap-2">
                        <div className="w-5 h-5 bg-zinc-900 flex items-center justify-center text-zinc-400 rounded-[2px] border border-zinc-800 shadow-inner">
                            <BareMetalServer size={12} className="stroke-[2.5px]" />
                        </div>
                        <span className="text-[11px] font-bold text-zinc-300 tracking-tight">
                            NAS Registry Maintenance: Bulk Import
                        </span>
                    </div>
                    <div className="flex items-center gap-1">
                        <DialogClose className="hover:bg-rose-500/20 p-1 transition-colors group rounded-[2px]">
                            <Close size={14} className="text-zinc-400 group-hover:text-rose-500" />
                        </DialogClose>
                    </div>
                </div>

                <div className="flex h-screen max-h-screen flex-col sm:h-[410px] sm:max-h-[calc(90vh-40px)]">
                    {/* Top Tab Bar - Premium Folder Tab Geometry (consistent with NasRegistrationModal) */}
                    <div className="bg-[#131316] border-b border-zinc-800/80 px-6 pt-2.5 pb-0 flex items-end gap-1 overflow-x-auto custom-scrollbar shrink-0 shadow-sm z-10 select-none">
                        {navTabs.map(tab => (
                            <button
                                key={tab.id}
                                type="button"
                                onClick={() => {
                                    setActiveTab(tab.id);
                                    if (tab.id !== 'import') {
                                        setResult(null);
                                        setFile(null);
                                    }
                                }}
                                className={cn(
                                    "flex items-center gap-2.5 px-4 text-[11px] font-bold tracking-wide transition-colors rounded-t shrink-0 relative outline-none select-none",
                                    activeTab === tab.id
                                        ? "bg-[#0c0c0e] border border-zinc-800 border-b-transparent text-zinc-100 h-[32px] z-20 -mb-[1px]"
                                        : "border border-transparent text-zinc-500 hover:text-zinc-300 hover:bg-zinc-900/20 h-[32px] -mb-[1px]"
                                )}
                            >
                                <span className={cn("transition-colors", activeTab === tab.id ? "text-zinc-100" : "text-zinc-600")}>
                                    {React.cloneElement(tab.icon as React.ReactElement<{ size?: number; stroke?: number }>, { size: 12 })}
                                </span>
                                {tab.label}
                            </button>
                        ))}
                    </div>

                    {/* Content Area */}
                    <div className="relative flex flex-1 flex-col overflow-hidden bg-zinc-950">
                        <div className="flex-1 overflow-y-auto p-5 custom-scrollbar">
                            {activeTab === 'import' && (
                                <div className="space-y-4">
                                    {!result ? (
                                        <div className="grid grid-cols-1 md:grid-cols-5 gap-5">
                                            {/* Left Panel: Dropzone & settings (col-span-3) */}
                                            <div className="col-span-3 space-y-4">
                                                <div className="space-y-1">
                                                    <h3 className="text-[12px] font-bold tracking-tight text-zinc-100">Bulk Asset Ingestion</h3>
                                                    <p className="text-[11px] text-zinc-500 font-medium">Upload infrastructure manifests in CSV or XLSX format.</p>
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
                                                        "relative group cursor-pointer border border-dashed transition-all p-5 flex flex-col items-center gap-3 rounded outline-none focus-within:ring-1 focus-within:ring-zinc-500/50",
                                                        file ? "border-emerald-400 bg-emerald-500/5 hover:bg-emerald-500/10" : 
                                                        isDragging ? "border-sky-400 bg-sky-500/5" :
                                                        "border-zinc-500 bg-black/20 hover:bg-black/40 hover:border-zinc-300"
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
                                                        "w-10 h-10 rounded flex items-center justify-center transition-transform group-hover:scale-110",
                                                        file ? "bg-emerald-500/20 text-emerald-500" : "bg-zinc-900 border border-zinc-800/50 text-zinc-400"
                                                    )}>
                                                         {file ? <Checkmark size={18} /> : <Import size={18} />}
                                                    </div>

                                                    <div className="flex flex-col items-center text-center gap-0.5">
                                                        <span className="text-[11px] font-bold text-zinc-200 truncate max-w-[200px]">
                                                            {file ? file.name : "Select infrastructure manifest"}
                                                        </span>
                                                        <span className="text-[9.5px] text-zinc-500 font-medium">
                                                            {file 
                                                                ? `Ready for ingestion (${(file.size / 1024).toFixed(1)} KB)`
                                                                : "Drag & drop or browse for CSV/XLSX assets"
                                                            }
                                                        </span>
                                                    </div>
                                                </div>

                                                <div className="flex items-center gap-3 rounded border border-zinc-800/50 bg-black/40 p-3">
                                                    {/* [2026-05-18] engineer@sistem.id
                                                        CHANGE  : Upgraded Checkbox component to size='sm' with custom boxClassName and checkClassName overrides.
                                                        REASON  : Fix default loud blue styling and outer layout squishing by letting the custom component handle size, using a premium zinc-300 fill on check with dark check icon.
                                                        IMPACT  : Import modal checkbox UI alignment and colors.
                                                        REF     : NOC-OPERATIONAL-REDSIGN */}
                                                    <Checkbox
                                                        id="skip-duplicates"
                                                        size="sm"
                                                        checked={skipDuplicates}
                                                        onCheckedChange={(val) => setSkipDuplicates(!!val)}
                                                        boxClassName="border-zinc-700 bg-transparent rounded-[2px] peer-checked:bg-zinc-300 peer-checked:border-zinc-300"
                                                        checkClassName="text-zinc-950 stroke-[3]"
                                                    />
                                                    <div className="flex flex-col">
                                                        <Label htmlFor="skip-duplicates" className="text-[10px] font-bold text-zinc-200 cursor-pointer">
                                                            Integrity protection policy
                                                        </Label>
                                                        <span className="text-[9px] text-zinc-500 font-medium leading-none mt-1">Skip existing infrastructure records</span>
                                                    </div>
                                                </div>
                                            </div>

                                            {/* Right Panel: Templates & Guidelines (col-span-2) */}
                                            <div className="col-span-2 space-y-4 border-l border-zinc-900/80 pl-5">
                                                <div className="space-y-1">
                                                    <h3 className="text-[12px] font-bold text-zinc-100 tracking-tight">Import Templates</h3>
                                                    <p className="text-[11px] text-zinc-500 font-medium">Download standardized schemas.</p>
                                                </div>

                                                <div className="grid grid-cols-1 gap-2">
                                                    <button 
                                                        type="button"
                                                        onClick={() => handleDownloadTemplate('xlsx')}
                                                        className="p-2.5 bg-black/40 border border-zinc-800 hover:border-zinc-500 hover:bg-zinc-900/50 transition-all flex items-center gap-3 group rounded cursor-pointer text-left outline-none"
                                                    >
                                                        <div className="w-8 h-8 bg-zinc-900 border border-zinc-800/50 flex items-center justify-center text-zinc-400 group-hover:text-emerald-500 group-hover:border-emerald-500/20 transition-all rounded shrink-0">
                                                            <List size={16} />
                                                        </div>
                                                        <div className="flex flex-col min-w-0">
                                                            <span className="text-[10.5px] font-bold text-zinc-200 transition-colors group-hover:text-emerald-500 truncate">Excel Template (.xlsx)</span>
                                                            <span className="text-[9px] text-zinc-500 font-medium truncate">Recommended standard</span>
                                                        </div>
                                                    </button>
                                                    
                                                    <button 
                                                        type="button"
                                                        onClick={() => handleDownloadTemplate('csv')}
                                                        className="p-2.5 bg-black/40 border border-zinc-800 hover:border-zinc-500 hover:bg-zinc-900/50 transition-all flex items-center gap-3 group rounded cursor-pointer text-left outline-none"
                                                    >
                                                        <div className="w-8 h-8 bg-zinc-900 border border-zinc-800/50 flex items-center justify-center text-zinc-400 group-hover:text-sky-500 group-hover:border-sky-500/20 transition-all rounded shrink-0">
                                                            <List size={16} />
                                                        </div>
                                                        <div className="flex flex-col min-w-0">
                                                            <span className="text-[10.5px] font-bold text-zinc-200 transition-colors group-hover:text-sky-500 truncate">CSV Template (.csv)</span>
                                                            <span className="text-[9px] text-zinc-500 font-medium truncate">Interchange text format</span>
                                                        </div>
                                                    </button>
                                                </div>

                                                <div className="p-3 bg-amber-500/5 border border-amber-500/10 flex gap-2 rounded">
                                                     <div className="p-1 bg-amber-500/10 h-fit rounded text-amber-500 shrink-0">
                                                         <Idea size={12} />
                                                     </div>
                                                     <div className="space-y-0.5 text-left">
                                                         <h5 className="text-[9px] font-black text-amber-500 uppercase tracking-wider block">Guidance</h5>
                                                         <p className="text-[9.5px] text-zinc-400 font-medium leading-normal">
                                                             The registry enforces unique constraints on NAS IP addresses to prevent routing conflicts.
                                                         </p>
                                                     </div>
                                                </div>
                                            </div>
                                        </div>
                                    ) : (
                                        <div className="animate-in fade-in slide-in-from-bottom-2 duration-300">
                                            <div className="border border-zinc-800 bg-zinc-900/20 overflow-hidden shadow-2xl rounded">
                                                <div className="px-6 py-4 border-b border-zinc-800 bg-zinc-900/50 flex items-center justify-between">
                                                    <span className="text-[11px] font-bold text-zinc-100">Provisioning Report</span>
                                                    <span className="text-[10px] font-bold text-zinc-500 tracking-tight">v1.0-stable</span>
                                                </div>
                                                <div className="grid grid-cols-4 divide-x divide-zinc-800">
                                                    <div className="p-4 flex flex-col items-center gap-1.5">
                                                        <span className="text-[10px] font-bold text-zinc-500">Total</span>
                                                        <span className="text-xl font-mono font-bold text-zinc-100">{result.total_rows}</span>
                                                    </div>
                                                    <div className="p-4 flex flex-col items-center gap-1.5">
                                                        <span className="text-[10px] font-bold text-emerald-500">Active</span>
                                                        <span className="text-xl font-mono font-bold text-emerald-500">{result.created}</span>
                                                    </div>
                                                    <div className="p-4 flex flex-col items-center gap-1.5">
                                                        <span className="text-[10px] font-bold text-zinc-500">Skipped</span>
                                                        <span className="text-xl font-mono font-bold text-zinc-300">{result.skipped}</span>
                                                    </div>
                                                    <div className="p-4 flex flex-col items-center gap-1.5">
                                                        <span className="text-[10px] font-bold text-rose-500">Failed</span>
                                                        <span className="text-xl font-mono font-bold text-rose-500">{result.failed}</span>
                                                    </div>
                                                </div>

                                                {result.errors.length > 0 && (
                                                    <div className="border-t border-zinc-800">
                                                        <div className="max-h-[140px] overflow-y-auto custom-scrollbar">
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
                                                                            <td className="px-6 py-2 text-[10px] font-mono text-zinc-500">#{err.row}</td>
                                                                            <td className="px-6 py-2 text-[10px] font-bold text-rose-200">{err.nasname}</td>
                                                                            <td className="px-6 py-2 text-[10px] text-rose-500 font-medium">{err.error}</td>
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

                            {activeTab === 'export' && (
                                <div className="space-y-4 pb-4">
                                    <div className="space-y-1">
                                        <h3 className="text-[12px] font-bold tracking-tight text-zinc-100">Registry Export</h3>
                                        <p className="text-[11px] text-zinc-500 font-medium">Extract the current state of the infrastructure registry for offline analysis or backup.</p>
                                    </div>

                                    <div className="flex flex-col items-center gap-4 rounded border border-zinc-800 bg-black/40 p-8">
                                        <div className="w-10 h-10 bg-zinc-900 border border-zinc-800/50 flex items-center justify-center text-zinc-400 rounded">
                                            <Export size={18} />
                                        </div>
                                        <div className="text-center space-y-0.5">
                                            <span className="text-[11px] font-bold text-zinc-100">Master registry export</span>
                                            <p className="text-[10px] text-zinc-500 font-medium max-w-[340px]">
                                                Generates a high-fidelity XLSX manifest containing all registered nodes, configurations, and monitoring parameters.
                                            </p>
                                        </div>
                                        <Button 
                                            onClick={handleExport}
                                            className="h-8 rounded border border-zinc-300/25 bg-zinc-200 px-6 text-[11px] font-bold text-zinc-950 shadow-md transition-colors hover:bg-white active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/40"
                                        >
                                            Generate XLSX Manifest
                                        </Button>
                                    </div>

                                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                                         <div className="flex items-center gap-3 rounded border border-zinc-800/50 bg-black/40 p-3">
                                             <Checkmark size={14} className="text-emerald-500 shrink-0" />
                                             <div className="space-y-0.5 text-left">
                                                 <span className="text-[9.5px] font-black text-zinc-300 leading-none block uppercase tracking-wider">Telemetry Included</span>
                                                 <span className="text-[9px] text-zinc-500 font-bold leading-normal">Node health, active sessions & latency parameters</span>
                                             </div>
                                         </div>
                                         <div className="flex items-center gap-3 rounded border border-zinc-800/50 bg-black/40 p-3">
                                             <Warning size={14} className="text-rose-500 shrink-0" />
                                             <div className="space-y-0.5 text-left">
                                                 <span className="text-[9.5px] font-black text-zinc-300 leading-none block uppercase tracking-wider">Security Masking</span>
                                                 <span className="text-[9px] text-zinc-500 font-bold leading-normal">RADIUS secrets are masked by default to protect keys</span>
                                             </div>
                                         </div>
                                    </div>
                                </div>
                            )}
                        </div>

                        {/* WinBox Style Action Footer */}
                        <div className="flex h-[52px] shrink-0 items-center justify-end gap-3 border-t border-zinc-800 bg-[#111113] px-5">
                            {activeTab === 'import' && !result && (
                                <>
                                    <Button
                                        onClick={onClose}
                                        disabled={isUploading}
                                        className="h-8 rounded bg-transparent px-4 text-[11px] font-bold text-zinc-400 transition-colors hover:bg-zinc-800 hover:text-zinc-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/50"
                                    >
                                        Cancel
                                    </Button>
                                    <Button
                                        onClick={handleUpload}
                                        disabled={!file || isUploading}
                                        isLoading={isUploading}
                                        className="h-8 rounded bg-zinc-200 px-5 text-[11px] font-bold text-zinc-950 shadow-[0_0_8px_rgba(255,255,255,0.05)] transition-colors hover:bg-white active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/40"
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
                                    className="h-8 rounded bg-zinc-200 px-5 text-[11px] font-bold text-zinc-950 shadow-[0_0_8px_rgba(255,255,255,0.05)] transition-colors hover:bg-white active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500/40"
                                >
                                    Finish operations
                                </Button>
                            )}
                        </div>
                    </div>
                </div>
            </DialogContent>
        </Dialog>
    );
}
