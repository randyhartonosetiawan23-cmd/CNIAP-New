// [2026-05-17] engineer@sistem.id
// CHANGE  : Refactored drawer buttons and dragbox icon container borders from rounded-sm to rounded.
// REASON  : Satisfy "coba ke 2" (attempt 2 / round 2) design request for 4px level 2 rounding.
// IMPACT  : NAS Import side-drawer provisioning flow UI component.
// REF     : UI-UX-PROFESSIONALIZATION, BORDER-RADIUS-HARMONIZATION-2

// [2026-05-07] Antigravity
// CHANGE  : Refactored NasImportModal to NasImportDrawer and modernized the bulk provisioning flow
// REASON  : Satisfying Rule 8 (Modern Standards) and Rule 9 (No-Gap Integration) for NOC operations
// IMPACT  : NAS Bulk Provisioning Module; improved operational context via side-drawer workflow
// REF     : UI-UX-PROFESSIONALIZATION, NOC-COMMAND-CENTER

"use client";

import React, { useState, useRef } from 'react';
import { IndustrialDrawer } from '@/components/ui/IndustrialDrawer';
import { Button } from '@/components/ui/Button';
import { Checkbox } from "@/components/ui/Checkbox";
import { Label } from "@/components/ui/Label";
import { 
    IconCheck as Check,
    IconUpload as Upload,
    IconFileSpreadsheet,
    IconListDetails,
    IconBulb
} from '@tabler/icons-react';
import { importNasBulk, getNasImportTemplate } from '@/services/radius-api';
import { useToast } from '@/context/ToastContext';
import { cn } from '@/lib/utils';

interface NasImportDrawerProps {
    isOpen: boolean;
    onClose: () => void;
    onSuccess: () => void;
    title?: string;
}

interface ImportResult {
    total_rows: number;
    created: number;
    skipped: number;
    failed: number;
    errors: Array<{ row: number; nasname: string; error: string }>;
}

export function NasImportDrawer({ isOpen, onClose, onSuccess, title = "Infrastructure Manifest Ingestion" }: NasImportDrawerProps) {
    const [file, setFile] = useState<File | null>(null);
    const [isUploading, setIsUploading] = useState(false);
    const [skipDuplicates, setSkipDuplicates] = useState(true);
    const [result, setResult] = useState<ImportResult | null>(null);
    const fileInputRef = useRef<HTMLInputElement>(null);
    const { showSuccess, showError, showInfo } = useToast();

    const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        const selectedFile = e.target.files?.[0];
        if (!selectedFile) return;

        const isCSV = selectedFile.name.endsWith('.csv');
        const isXLSX = selectedFile.name.endsWith('.xlsx');

        if (isCSV || isXLSX) {
            setFile(selectedFile);
            setResult(null);
        } else {
            showError('Please upload a valid CSV or XLSX manifest.');
        }
    };

    const handleUpload = async () => {
        if (!file) return;

        setIsUploading(true);
        try {
            const data = await importNasBulk(file, skipDuplicates);

            setResult(data);
            if (data.created > 0) {
                showSuccess(`Successfully provisioned ${data.created} assets.`);
                onSuccess();
            } else if (data.errors.length > 0) {
                showError('Import completed with exceptions.');
            } else if (data.skipped > 0) {
                showInfo(`Processed file. ${data.skipped} items were skipped (duplicates).`);
            }
        } catch (err) {
            showError((err as Error).message || 'Failed to process infrastructure manifest.');
        } finally {
            setIsUploading(false);
        }
    };

    const handleDownloadTemplate = (format: 'csv' | 'xlsx') => {
        getNasImportTemplate(format).catch(() => showError('Failed to retrieve template manifest.'));
    };

    return (
        <IndustrialDrawer
            isOpen={isOpen}
            onClose={onClose}
            title={title}
            subtitle="Bulk provisioning protocol via CSV or XLSX infrastructure manifests"
            width="max-w-2xl"
            footer={
                <div className="flex items-center justify-end gap-3">
                    {!result ? (
                        <>
                            <Button
                                variant="ghost"
                                onClick={onClose}
                                disabled={isUploading}
                                className="h-10 px-6 font-bold text-[11px] text-zinc-500 hover:text-zinc-100 transition-all tracking-tight"
                            >
                                Cancel
                            </Button>
                            <Button
                                onClick={handleUpload}
                                disabled={!file || isUploading}
                                isLoading={isUploading}
                                className="h-10 bg-zinc-100 hover:bg-white text-zinc-950 rounded px-8 font-bold text-[11px] shadow-lg transition-all tracking-tight"
                            >
                                Start ingestion
                            </Button>
                        </>
                    ) : (
                        <Button
                            onClick={() => {
                                setResult(null);
                                setFile(null);
                                onClose();
                            }}
                            className="h-10 bg-zinc-800 hover:bg-zinc-700 text-zinc-100 rounded px-8 font-bold text-[11px] transition-all tracking-tight"
                        >
                            Close & sync registry
                        </Button>
                    )}
                </div>
            }
        >
            <div className="space-y-8 py-2">
                {/* Protocol Selection & Template Extraction */}
                <div className="p-6 bg-zinc-950 border border-zinc-800 space-y-6">
                    <div className="flex items-center justify-between">
                        <div className="flex items-center gap-3">
                            <div className="p-2 bg-zinc-900 border border-zinc-800">
                                <IconBulb className="w-4 h-4 text-zinc-400" />
                            </div>
                            <div className="flex flex-col">
                                <span className="text-[11px] font-bold text-zinc-100 tracking-tight">Provisioning templates</span>
                                <span className="text-[9px] text-zinc-500 font-medium">Standardized schema for bulk ingestion</span>
                            </div>
                        </div>
                        <div className="flex items-center gap-2">
                            <Button
                                variant="outline"
                                size="sm"
                                onClick={() => handleDownloadTemplate('xlsx')}
                                className="h-8 text-[10px] font-bold border-zinc-800 bg-zinc-900 hover:bg-zinc-800 text-zinc-400"
                            >
                                <IconFileSpreadsheet className="w-3.5 h-3.5 mr-2" /> xlsx
                            </Button>
                            <Button
                                variant="outline"
                                size="sm"
                                onClick={() => handleDownloadTemplate('csv')}
                                className="h-8 text-[10px] font-bold border-zinc-800 bg-zinc-900 hover:bg-zinc-800 text-zinc-400"
                            >
                                <IconListDetails className="w-3.5 h-3.5 mr-2" /> csv
                            </Button>
                        </div>
                    </div>
                </div>

                {/* Upload Zone */}
                {!result && (
                    <div
                        onClick={() => fileInputRef.current?.click()}
                        className={cn(
                            "relative group cursor-pointer border-2 border-dashed transition-all p-12 flex flex-col items-center gap-4",
                            file ? "border-emerald-500/30 bg-emerald-500/5" : "border-zinc-800 bg-zinc-950 hover:bg-zinc-900/50 hover:border-zinc-700"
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
                            {file ? <Check className="w-8 h-8" /> : <Upload className="w-8 h-8" />}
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
                )}

                {/* Conflict Resolution Policy */}
                {!result && (
                    <div className="p-6 bg-zinc-950 border border-zinc-800 space-y-4">
                        <div className="flex items-center gap-4">
                            <Checkbox
                                id="skip-duplicates"
                                checked={skipDuplicates}
                                onCheckedChange={(val) => setSkipDuplicates(!!val)}
                                className="border-zinc-700 data-[state=checked]:bg-emerald-500"
                            />
                            <div className="flex flex-col">
                                <Label htmlFor="skip-duplicates" className="text-[11px] font-bold text-zinc-100 cursor-pointer">
                                    Integrity protection policy
                                </Label>
                                <span className="text-[9px] text-zinc-500 font-medium">Skip infrastructure records that already exist in the registry</span>
                            </div>
                        </div>
                    </div>
                )}

                {/* Result Plane */}
                {result && (
                    <div className="animate-in fade-in slide-in-from-bottom-2 duration-300">
                        <div className="border border-zinc-800 bg-zinc-950 overflow-hidden shadow-2xl">
                            <div className="px-6 py-4 border-b border-zinc-800 bg-zinc-900/50 flex items-center justify-between">
                                <span className="text-[11px] font-bold text-zinc-100">Provisioning report</span>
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
                                    <div className="max-h-[160px] overflow-y-auto custom-scrollbar">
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
        </IndustrialDrawer>
    );
}
