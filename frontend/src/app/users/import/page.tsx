"use client";

import { apiFetch } from "@/lib/api-client";
import { AnimatePresence, motion } from "framer-motion";
import { AlertTriangle, Check, FileText, RefreshCw, Upload, Users } from "lucide-react";
import React, { useRef, useState } from "react";
import { useToast } from "@/context/ToastContext";
import { PageContainer } from "@/components/ui/PageContainer";
import { PageHeader } from "@/components/layout/PageHeader";

interface ImportSummary {
    total_rows: number;
    success_count: number;
    failed_count: number;
    skipped_count: number;
    errors: { row: number | string; error: string }[];
}

export default function ImportUsersPage() {
    const [file, setFile] = useState<File | null>(null);
    const [isDragging, setIsDragging] = useState(false);
    const [isUploading, setIsUploading] = useState(false);
    const [passwordPattern, setPasswordPattern] = useState("{username}123!");
    const fileInputRef = useRef<HTMLInputElement>(null);
    const [result, setResult] = useState<ImportSummary | null>(null);
    const { showSuccess, showError } = useToast();

    const handleDragOver = (e: React.DragEvent) => {
        e.preventDefault();
        setIsDragging(true);
    };

    const handleDragLeave = (e: React.DragEvent) => {
        e.preventDefault();
        setIsDragging(false);
    };

    const handleDrop = (e: React.DragEvent) => {
        e.preventDefault();
        setIsDragging(false);
        if (e.dataTransfer.files && e.dataTransfer.files[0]) {
            validateAndSetFile(e.dataTransfer.files[0]);
        }
    };

    const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
        if (e.target.files && e.target.files[0]) {
            validateAndSetFile(e.target.files[0]);
        }
    };

    const validateAndSetFile = (file: File) => {
        if (file.type !== "text/csv" && !file.name.endsWith(".csv")) {
            showError("Invalid File Type", "Only CSV files are allowed.");
            return;
        }
        setFile(file);
        setResult(null);
    };

    const handleUpload = async () => {
        if (!file) return;

        setIsUploading(true);
        const formData = new FormData();
        formData.append("file", file);
        if (passwordPattern) {
            formData.append("password_pattern", passwordPattern);
        }

        try {
            const data = await apiFetch<ImportSummary>("/users/import-csv", {
                method: "POST",
                body: formData,
            });
            setResult(data);
            showSuccess("Import Complete", `${data.success_count} users imported successfully.`);
        } catch (error) {
            console.error("Upload failed", error);
            showError("Upload Failed", "Upload failed. Please check the console for details.");
        } finally {
            setIsUploading(false);
        }
    };

    return (
        <PageContainer>
            <PageHeader
                title="Bulk User Import"
                subtitle="Upload a CSV file to create multiple users at once."
                icon={Users}
                breadcrumbs={[{ label: "Users", href: "/users" }, { label: "Import" }]}
            />

            {/* Upload Area */}
            {!result ? (
                <div className="space-y-4">
                    <div
                        onDragOver={handleDragOver}
                        onDragLeave={handleDragLeave}
                        onDrop={handleDrop}
                        onClick={() => fileInputRef.current?.click()}
                        className={`
                            border-2 border-dashed rounded-2xl p-12 flex flex-col items-center justify-center cursor-pointer transition-all
                            ${isDragging
                                ? "border-primary bg-[rgba(6,182,212,0.05)] scale-[1.02]"
                                : "border-[rgba(255,255,255,0.1)] hover:border-[rgba(255,255,255,0.2)] hover:bg-[rgba(255,255,255,0.05)]"}
                        `}
                        style={{ minHeight: "300px" }}
                    >
                        <input
                            type="file"
                            ref={fileInputRef}
                            className="hidden"
                            accept=".csv"
                            onChange={handleFileSelect}
                        />

                        <AnimatePresence mode="wait">
                            {file ? (
                                <motion.div
                                    initial={{ opacity: 0, scale: 0.9 }}
                                    animate={{ opacity: 1, scale: 1 }}
                                    exit={{ opacity: 0, scale: 0.9 }}
                                    className="text-center"
                                >
                                    <div className="w-16 h-16 rounded-2xl bg-green-500/20 flex items-center justify-center mx-auto mb-4 text-green-500">
                                        <FileText className="w-8 h-8" />
                                    </div>
                                    <h3 className="text-lg font-bold mb-1">{file.name}</h3>
                                    <p className="text-sm opacity-[0.6] mb-6">{(file.size / 1024).toFixed(2)} KB</p>

                                    <button
                                        onClick={(e) => { e.stopPropagation(); setFile(null); }}
                                        className="text-red-400 hover:text-red-300 text-sm font-medium underline"
                                    >
                                        Remove File
                                    </button>
                                </motion.div>
                            ) : (
                                <motion.div
                                    initial={{ opacity: 0, y: 10 }}
                                    animate={{ opacity: 1, y: 0 }}
                                    exit={{ opacity: 0, y: -10 }}
                                    className="text-center"
                                >
                                    <div className="w-16 h-16 rounded-2xl bg-[rgba(255,255,255,0.05)] flex items-center justify-center mx-auto mb-4 text-[rgba(255,255,255,0.4)]">
                                        <Upload className="w-8 h-8" />
                                    </div>
                                    <p className="text-sm text-gray-400">Drag &amp; Drop CSV File</p>
                                    <p className="text-sm opacity-[0.6] max-w-xs mx-auto">
                                        Or click to browse. File must contain headers:
                                        <code className="bg-[rgba(255,255,255,0.1)] px-1 py-0.5 rounded mx-1 text-xs">username</code>,
                                        <code className="bg-[rgba(255,255,255,0.1)] px-1 py-0.5 rounded mx-1 text-xs">email</code>
                                    </p>
                                </motion.div>
                            )}
                        </AnimatePresence>
                    </div>

                    {file && (
                        <div className="space-y-4">
                            <div className="bg-[rgba(255,255,255,0.05)] p-4 rounded-xl border border-[rgba(255,255,255,0.1)]">
                                <label className="block text-sm font-medium mb-2" style={{ color: "var(--color-foreground-muted)" }}>
                                    Default Password Pattern (if missing in CSV)
                                </label>
                                <div className="flex gap-2">
                                    <input
                                        type="text"
                                        value={passwordPattern}
                                        onChange={(e) => setPasswordPattern(e.target.value)}
                                        className="flex-1 bg-[rgba(0,0,0,0.2)] border border-[rgba(255,255,255,0.1)] rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-primary"
                                        placeholder="{username}123!"
                                    />
                                    <div className="text-xs opacity-[0.5] flex items-center gap-2">
                                        <span>Use:</span>
                                        <code className="bg-[rgba(255,255,255,0.1)] px-1 rounded">{`{username}`}</code>
                                        <code className="bg-[rgba(255,255,255,0.1)] px-1 rounded">{`{email}`}</code>
                                    </div>
                                </div>
                            </div>

                            <div className="flex justify-end">
                                <button
                                    onClick={handleUpload}
                                    disabled={isUploading}
                                    className="bg-primary hover:bg-primary-dark disabled:opacity-[0.5] disabled:cursor-not-allowed text-white px-8 py-3 rounded-xl font-bold flex items-center gap-2 transition-all shadow-lg hover:shadow-[rgba(6,182,212,0.25)]"
                                    style={{ background: "var(--gradient-primary)" }}
                                >
                                    {isUploading ? (
                                        <><RefreshCw className="w-5 h-5 animate-spin" /> Uploading...</>
                                    ) : (
                                        <><Check className="w-5 h-5" /> Import Users</>
                                    )}
                                </button>
                            </div>
                        </div>
                    )}
                </div>
            ) : (
                // Result View
                <motion.div
                    initial={{ opacity: 0, y: 20 }}
                    animate={{ opacity: 1, y: 0 }}
                    className="space-y-6"
                >
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                        <div className="p-6 rounded-2xl bg-green-500/10 border border-green-500/20 text-center">
                            <h3 className="text-green-500 font-bold mb-1">Success</h3>
                            <p className="text-4xl font-bold">{result.success_count}</p>
                            <p className="text-sm opacity-[0.6]">Created</p>
                        </div>
                        <div className="p-6 rounded-2xl bg-yellow-500/10 border border-yellow-500/20 text-center">
                            <h3 className="text-yellow-500 font-bold mb-1">Skipped</h3>
                            <p className="text-4xl font-bold">{result.skipped_count}</p>
                            <p className="text-sm opacity-[0.6]">Duplicates</p>
                        </div>
                        <div className="p-6 rounded-2xl bg-red-500/10 border border-red-500/20 text-center">
                            <h3 className="text-red-500 font-bold mb-1">Failed</h3>
                            <p className="text-4xl font-bold">{result.failed_count}</p>
                            <p className="text-sm opacity-[0.6]">Errors</p>
                        </div>
                    </div>

                    {result.errors.length > 0 && (
                        <div className="border rounded-2xl overflow-hidden" style={{ borderColor: "var(--color-border)", background: "var(--color-card)" }}>
                            <div className="bg-red-500/10 px-6 py-4 border-b border-red-500/10 flex items-center gap-2">
                                <AlertTriangle className="w-5 h-5 text-red-500" />
                                <h3 className="font-bold text-red-500">Error Details</h3>
                            </div>
                            <div className="max-h-75 overflow-y-auto p-4 space-y-2">
                                {result.errors.map((err, idx) => (
                                    <div key={idx} className="flex gap-4 p-3 rounded bg-[rgba(255,255,255,0.05)] text-sm font-mono">
                                        <span className="opacity-[0.5] w-16">Row {err.row}</span>
                                        <span className="text-red-400">{err.error}</span>
                                    </div>
                                ))}
                            </div>
                        </div>
                    )}

                    <div className="flex justify-center pt-4">
                        <button
                            onClick={() => { setFile(null); setResult(null); }}
                            className="px-6 py-2 rounded-xl font-bold border hover:bg-[rgba(255,255,255,0.05)] transition-colors"
                            style={{ borderColor: "var(--color-border)" }}
                        >
                            Import Another File
                        </button>
                    </div>
                </motion.div>
            )}
        </PageContainer>
    );
}
