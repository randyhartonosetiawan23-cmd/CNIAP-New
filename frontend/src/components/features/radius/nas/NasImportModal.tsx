// [2026-05-01] Antigravity
// CHANGE  : Professionalized NasImportModal by removing 'AI Slop' (glows, blurs) and ensuring WCAG contrast
// REASON  : Meet Enterprise Grade standards and accessibility compliance
// IMPACT  : NasImportModal UI consistency
// REF     : UI-UX-PROFESSIONALIZATION

"use client";

import React, { useState, useRef } from 'react';
import { Modal } from '@/components/ui/Modal';
import { Button } from '@/components/ui/Button';
import { Checkbox } from "@/components/ui/Checkbox";
import { Label } from "@/components/ui/Label";
import { 
    IconFileImport as FileImport, 
    IconDownload as Download, 
    IconAlertCircle as AlertCircle,
    IconCheck as Check,
    IconUpload as Upload
} from '@tabler/icons-react';
import { apiFetch } from '@/lib/api-client';
import { useToast } from '@/context/ToastContext';
import { cn } from '@/lib/utils';

interface NasImportModalProps {
    isOpen: boolean;
    onClose: () => void;
    onSuccess: () => void;
}

interface ImportResult {
    total: number;
    created: number;
    skipped: number;
    errors: string[];
}

export function NasImportModal({ isOpen, onClose, onSuccess }: NasImportModalProps) {
    const [file, setFile] = useState<File | null>(null);
    const [isUploading, setIsUploading] = useState(false);
    const [skipDuplicates, setSkipDuplicates] = useState(true);
    const [result, setResult] = useState<ImportResult | null>(null);
    const fileInputRef = useRef<HTMLInputElement>(null);
    const { showSuccess, showError } = useToast();

    const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        const selectedFile = e.target.files?.[0];
        if (selectedFile && selectedFile.type === 'text/csv') {
            setFile(selectedFile);
            setResult(null);
        } else if (selectedFile) {
            showError('Please upload a valid CSV file.');
        }
    };

    const handleUpload = async () => {
        if (!file) return;

        setIsUploading(true);
        const formData = new FormData();
        formData.append('file', file);

        try {
            const data = await apiFetch<ImportResult>(`/radius/nas/import?skip_duplicates=${skipDuplicates}`, {
                method: 'POST',
                body: formData,
            });

            setResult(data);
            if (data.created > 0) {
                showSuccess(`Successfully provisioned ${data.created} assets.`);
                onSuccess();
            } else if (data.errors.length > 0) {
                showError('Import completed with errors.');
            }
        } catch (err) {
            showError((err as Error).message || 'Failed to process import.');
        } finally {
            setIsUploading(false);
        }
    };

    const downloadTemplate = async () => {
        try {
            const response = await fetch(`${process.env.NEXT_PUBLIC_API_URL || ''}/api/v1/radius/nas/import/template`, {
                headers: {
                    'Authorization': `Bearer ${localStorage.getItem('token')}`
                }
            });
            const blob = await response.blob();
            const url = window.URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = 'nas_import_template.csv';
            document.body.appendChild(a);
            a.click();
            window.URL.revokeObjectURL(url);
        } catch (err) {
            showError('Failed to download template.');
        }
    };

    return (
        <Modal
            open={isOpen}
            onOpenChange={(open) => !open && onClose()}
            title={
                <div className="flex items-center gap-3">
                    <div className="p-2.5 rounded-none bg-zinc-800 border border-zinc-700">
                        <FileImport className="w-5 h-5 text-zinc-100" />
                    </div>
                    <div className="flex flex-col">
                        <span className="font-bold uppercase tracking-tight text-lg text-zinc-100">
                            Bulk Infrastructure Provisioning
                        </span>
                        <span className="text-[10px] text-zinc-500 uppercase font-bold tracking-widest mt-1">
                            Import NAS endpoints via CSV Manifest
                        </span>
                    </div>
                </div>
            }
            size="md"
        >
            <div className="space-y-6 p-1">
                {!result ? (
                    <>
                        <div 
                            onClick={() => fileInputRef.current?.click()}
                            className={cn(
                                "border-2 border-dashed rounded-none p-10 flex flex-col items-center justify-center gap-4 transition-all cursor-pointer group",
                                file ? "border-zinc-500 bg-zinc-900/50" : "border-zinc-800 hover:border-zinc-600 hover:bg-zinc-900/30"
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
                                "w-16 h-16 rounded-none flex items-center justify-center transition-all",
                                file ? "bg-zinc-100 text-zinc-950" : "bg-zinc-800 text-zinc-600 group-hover:text-zinc-400"
                            )}>
                                {file ? <Check className="w-8 h-8" /> : <Upload className="w-8 h-8" />}
                            </div>
                            <div className="text-center">
                                <p className="text-sm font-bold text-zinc-100">
                                    {file ? file.name : "Drop manifest here or click to browse"}
                                </p>
                                <p className="text-[10px] text-zinc-500 uppercase font-bold tracking-widest mt-1">
                                    Supported format: RFC 4180 CSV (.csv)
                                </p>
                            </div>
                        </div>

                        <div className="flex items-center justify-between p-4 rounded-none bg-zinc-900/50 border border-zinc-800">
                            <div className="flex items-center gap-3">
                                <Checkbox 
                                    id="skip-duplicates" 
                                    checked={skipDuplicates} 
                                    onCheckedChange={(val) => setSkipDuplicates(!!val)}
                                    className="border-zinc-700 data-[state=checked]:bg-zinc-100 data-[state=checked]:border-zinc-100 data-[state=checked]:text-zinc-950"
                                />
                                <Label htmlFor="skip-duplicates" className="text-[10px] font-bold uppercase tracking-widest text-zinc-400 cursor-pointer hover:text-zinc-300">
                                    Skip duplicate identities
                                </Label>
                            </div>
                            <Button 
                                variant="ghost" 
                                size="sm" 
                                onClick={downloadTemplate}
                                className="h-8 text-[10px] font-bold uppercase tracking-widest text-zinc-400 hover:text-zinc-100"
                            >
                                <Download className="w-3.5 h-3.5 mr-1.5" /> Template
                            </Button>
                        </div>

                        <div className="flex justify-end gap-3 pt-4 border-t border-zinc-800">
                            <Button 
                                variant="ghost" 
                                onClick={onClose} 
                                className="h-11 px-6 rounded-none text-[10px] font-bold uppercase tracking-widest text-zinc-500 hover:text-zinc-100"
                            >
                                Cancel
                            </Button>
                            <Button 
                                onClick={handleUpload} 
                                disabled={!file || isUploading}
                                isLoading={isUploading}
                                className="h-11 px-8 rounded-none bg-zinc-100 hover:bg-white text-zinc-950 text-[10px] font-bold uppercase tracking-widest shadow-sm active:scale-[0.98] transition-all"
                            >
                                Process Manifest
                            </Button>
                        </div>
                    </>
                ) : (
                    <div className="space-y-6 animate-in fade-in slide-in-from-bottom-4">
                        <div className="grid grid-cols-3 gap-4">
                            <div className="p-4 rounded-none bg-zinc-900/50 border border-zinc-800 text-center">
                                <p className="text-[10px] font-bold text-zinc-500 uppercase tracking-widest">Total</p>
                                <p className="text-2xl font-bold mt-1 text-zinc-100">{result.total}</p>
                            </div>
                            <div className="p-4 rounded-none bg-emerald-950/20 border border-emerald-900/30 text-center">
                                <p className="text-[10px] font-bold text-emerald-500 uppercase tracking-widest">Created</p>
                                <p className="text-2xl font-bold text-emerald-400 mt-1">{result.created}</p>
                            </div>
                            <div className="p-4 rounded-none bg-amber-950/20 border border-amber-900/30 text-center">
                                <p className="text-[10px] font-bold text-amber-500 uppercase tracking-widest">Skipped</p>
                                <p className="text-2xl font-bold text-amber-400 mt-1">{result.skipped}</p>
                            </div>
                        </div>

                        {result.errors.length > 0 && (
                            <div className="space-y-3">
                                <h5 className="text-[10px] font-bold uppercase tracking-widest text-rose-400 flex items-center gap-2">
                                    <AlertCircle className="w-4 h-4" /> Processing Exceptions
                                </h5>
                                <div className="max-h-[150px] overflow-y-auto space-y-2 pr-2 custom-scrollbar">
                                    {result.errors.map((err, i) => (
                                        <div key={i} className="p-3 rounded-none bg-rose-950/20 border border-rose-900/30 text-[10px] font-bold text-rose-300 uppercase leading-relaxed tracking-tight">
                                            {err}
                                        </div>
                                    ))}
                                </div>
                            </div>
                        )}

                        <div className="flex justify-end pt-4 border-t border-zinc-800">
                            <Button 
                                onClick={() => {
                                    setResult(null);
                                    setFile(null);
                                    onClose();
                                }} 
                                className="h-11 px-8 rounded-none bg-zinc-800 hover:bg-zinc-700 text-zinc-100 text-[10px] font-bold uppercase tracking-widest transition-colors"
                            >
                                Close & Sync
                            </Button>
                        </div>
                    </div>
                )}
            </div>
        </Modal>
    );
}
