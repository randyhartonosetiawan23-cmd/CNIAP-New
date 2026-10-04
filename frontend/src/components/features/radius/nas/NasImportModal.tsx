// [DATE: 2026-09-20] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Report partial persistence accurately, accept case-insensitive manifests, and keep mobile actions reachable.
// REASON  : Execution failures can occur after some rows commit, uppercase extensions were rejected, and viewport-height nesting clipped controls.
// IMPACT  : NAS import result truthfulness, file selection, retry workflow, and responsive dialog geometry.
// REF     : NAS-ENTERPRISE-UX-ACCURACY-2026-09-20

// [DATE: 2026-09-20] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Preserve valid import work across tabs, clear stale invalid selections, explain atomic failures, and correct export scope copy.
// REASON  : Hidden state loss, stale executable files, and overstated telemetry/export behavior made bulk decisions unsafe.
// IMPACT  : NAS import/export decision safety, modal workspace height, and operator-facing copy; API contracts are unchanged.
// REF     : NAS-ENTERPRISE-UX-AUDIT-2026-09-20

// [DATE: 2026-09-20] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Unify import/export tabs, surfaces, copy, responsiveness, and keyboard file selection.
// REASON  : The workflow mixed local dark colors, inflated copy, and a mouse-only drop zone.
// IMPACT  : NAS import/export presentation and accessibility; parsing and API behavior are unchanged.
// REF     : NAS-UI-POLISH-2026-09-20

// [DATE: 2026-09-18] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Align import/export modal tabs and actions with the shared neutral enterprise control scale.
// REASON  : Local blue focus treatments and mixed button implementations made one workflow visually inconsistent with NAS controls.
// IMPACT  : Modal presentation and focus states only; file parsing, upload, export, and tab behavior remain unchanged.
// REF     : UI-UX-NAS-BASELINE-2026-09-18

// [DATE: 2026-09-17] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Replace broad transition-all utilities with explicit interaction transitions.
// REASON  : Broad transitions animated unrelated layout properties and made dense enterprise screens feel imprecise.
// IMPACT  : Frontend transition styling only; state, layout logic, handlers, and data flows remain unchanged.
// REF     : UI-INTERACTION-CONSISTENCY-2026-09-17

// [DATE: 2026-07-12] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Aligned NAS import/export modal with the professional NAS dialog baseline.
// REASON  : Bulk import was using extra motion, scale, shadows, and mixed surfaces that felt inconsistent beside create/edit/detail.
// IMPACT  : NAS import/export modal chrome, dropzone motion, and action hierarchy.
// REF     : NAS-UI-BASELINE-2026-07-12

// [2026-05-18] engineer@sistem.id
// CHANGE : Polished borders to border-zinc-800/80 globally, brightened template buttons with hover:border-zinc-500, improved guidelines readability to text-[9.5px], and standardized action button fonts to text-[11px] for premium high-fidelity finish.
// REASON : Satisfies user request to polish the import component to make it look even neater and highly refined.
// IMPACT : NAS bulk asset import modal, template actions, and layout behavior.
// REF : NAS-IMPORT-MODAL-POLISH

// [2026-05-18] engineer@sistem.id
// CHANGE : Combined Bulk Import and Import Templates tabs into a highly compact, side-by-side 2-column layout in a single tab. Harmonized top tab header design to folder-tab geometry for total visual consistency. Brightened the dashed dropzone border colors.
// REASON : Satisfies user requests for UI/UX consistency, tab consolidation, layout compactness, and brighter dashed borders.
// IMPACT : NAS bulk asset import modal, template actions, and layout behavior.
// REF : NAS-IMPORT-MODAL-COMPACT-REDESIGN

// [2026-05-17] engineer@sistem.id
// CHANGE : Standardized border radius of modal dialogs, inputs, checkboxes, panels, buttons, and badges from rounded-sm/rounded-t-sm to rounded/rounded-t.
// REASON : Satisfy "coba ke 2" (attempt 2 / round 2) design request for 4px level 2 rounding.
// IMPACT : NAS operational view, forms, detail views, and bulk actions.
// REF : BORDER-RADIUS-HARMONIZATION-2

// [2026-05-17] engineer@sistem.id
// CHANGE : Swapped clashing icons for unique Carbon icons (Catalog, List, BareMetalServer) and optimized padding from p-8 to p-6.
// REASON : Avoid clashing with the sidebar navigation icons and establish total structural symmetry with NasDetailModal/NasRegistrationModal.
// IMPACT : Bulk import and export modal tabs, dropzones, template actions, and content padding.
// REF : ICON-UNIQUENESS-STEALTH

// [2026-05-18] engineer@sistem.id
// CHANGE : Aligned NasImportModal sizing to max-w-2xl and overhauled Templates/Export tabs with flat industrial styling.
// REASON : Satisfies user request for adjusted import/export page design, scroll clearances, and standardized modal widths.
// IMPACT : Bulk import/export operations modal layout, template download views, export layouts, and padding.
// REF : NAS-MODAL-STANDARDIZATION-EXPORT-REDESIGN

// [2026-05-25] Codex
// CHANGE : Moved import modal reset logic into an effect and tightened the import/export result surface.
// REASON : Prevent render-phase state updates and make the import workflow easier to follow after upload.
// IMPACT : NasImportModal initialization, result reporting, and footer actions.
// REF : NAS-IMPORT-MODAL-POLISH-2026-05-25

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
} from '@/lib/icons/carbon';
import { importNasBulk, getNasImportTemplate, exportNasXlsx } from '@/services/radius-api';
import { useToast } from '@/context/ToastContext';
import { cn } from '@/lib/utils';
import { useTabs } from '@/components/ui/Tabs';
import { NasTabBar } from './NasTabBar';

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
 const [isExporting, setIsExporting] = useState(false);
 const operationRef = useRef(false);
 const isBusy = isUploading || isExporting;
 const [skipDuplicates, setSkipDuplicates] = useState(true);
 const [result, setResult] = useState<ImportResult | null>(null);
 const [isDragging, setIsDragging] = useState(false);
 const { activeTab, setActiveTab } = useTabs('import');
 const fileInputRef = useRef<HTMLInputElement>(null);
 const { showSuccess, showError, showInfo } = useToast();

 const handleClose = (open?: boolean) => {
 if (open === true || operationRef.current) return;
 onClose();
 };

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
 if (operationRef.current) return;
 const selectedFile = e.target.files?.[0];
 if (!selectedFile) return;

 const extension = selectedFile.name.toLowerCase();
 const isCSV = extension.endsWith('.csv');
 const isXLSX = extension.endsWith('.xlsx');

 if (isCSV || isXLSX) {
 setFile(selectedFile);
 setResult(null);
 } else {
 setFile(null);
 setResult(null);
 e.currentTarget.value = '';
 showError('Invalid Format', 'Please upload a valid CSV or XLSX manifest.');
 }
 };

 const handleUpload = async () => {
 if (!file || operationRef.current) return;

 operationRef.current = true;
 setIsUploading(true);
 try {
 const data = await importNasBulk(file, skipDuplicates);

 setResult(data);
 if (data.errors.length > 0 && data.created > 0) {
 showError('Partial Import', `${data.created} assets were created; ${data.failed} failed. Review the row-level errors before retrying.`);
 onSuccess();
 } else if (data.created > 0) {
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
 operationRef.current = false;
 setIsUploading(false);
 }
 };

 const handleDownloadTemplate = (format: 'csv' | 'xlsx') => {
 getNasImportTemplate(format).catch(() => showError('Template Error', 'Failed to retrieve template manifest.'));
 };

 const handleExport = async () => {
 if (operationRef.current) return;
 operationRef.current = true;
 setIsExporting(true);
 try {
 await exportNasXlsx();
 showSuccess('Export Successful', 'Infrastructure registry exported to XLSX.');
 } catch {
 showError('Export Failed', 'Failed to generate infrastructure export.');
 } finally {
 operationRef.current = false;
 setIsExporting(false);
 }
 };

 const navTabs = [
 { id: 'import', label: 'Bulk Import', icon: <Import size={14} /> },
 { id: 'export', label: 'Registry Export', icon: <Export size={14} /> }
 ];

 return (
 <Dialog open={isOpen} onOpenChange={handleClose}>
  <DialogContent aria-busy={isBusy} className="nas-workspace flex h-[100dvh] max-h-[100dvh] w-full max-w-none flex-col overflow-hidden rounded-none border border-border bg-surface-0 p-0 shadow-panel-soft [&>button]:hidden sm:my-6 sm:h-[min(680px,calc(100dvh-48px))] sm:w-[calc(100vw-32px)] lg:w-[860px]">
 <DialogTitle className="sr-only">NAS import and export</DialogTitle>
 
 {/* Dialog header */}
 <div className="flex items-center justify-between border-b border-border bg-surface-0 px-4 py-3 select-none">
 <div className="flex items-center gap-2">
  <div className="flex h-5 w-5 items-center justify-center rounded-none border border-border bg-surface-1 text-muted-foreground">
 <BareMetalServer size={12} className="stroke-[2.5px]" />
 </div>
 <span className="text-[16px] font-semibold text-foreground tracking-tight">
 NAS import and export
 </span>
 </div>
 <div className="flex items-center gap-1">
 <DialogClose disabled={isBusy} aria-label="Close NAS import and export" className="flex h-9 w-9 items-center justify-center rounded-none text-muted-foreground transition-colors hover:bg-surface-highlight hover:text-foreground disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
 <Close size={14} />
 </DialogClose>
 </div>
 </div>

 <div className="flex min-h-0 flex-1 flex-col">
 <NasTabBar
 tabs={navTabs}
 activeTab={activeTab}
 onChange={setActiveTab}
 label="NAS import and export sections"
 disabled={isBusy}
 />

 {/* Content Area */}
 <div className="relative flex flex-1 flex-col overflow-hidden bg-surface-0">
 <div id={`panel-${activeTab}`} role="tabpanel" aria-labelledby={`tab-${activeTab}`} tabIndex={0} className="min-h-0 flex-1 overflow-y-auto p-3 sm:p-5 custom-scrollbar">
 {activeTab === 'import' && (
 <div className="space-y-4">
 {!result ? (
 <div className="grid grid-cols-1 md:grid-cols-5 gap-5">
 {/* Left Panel: Dropzone & settings (col-span-3) */}
 <div className="space-y-4 md:col-span-3">
 <div className="space-y-1">
 <h3 className="text-[13px] font-semibold tracking-tight text-foreground">Import NAS devices</h3>
 <p className="text-[11px] text-muted-foreground font-medium">Upload a CSV or XLSX inventory file.</p>
 </div>

 <label
 htmlFor="nas-import-file"
 onDragOver={(e) => { e.preventDefault(); setIsDragging(true); }}
 onDragEnter={(e) => { e.preventDefault(); setIsDragging(true); }}
 onDragLeave={(e) => { e.preventDefault(); setIsDragging(false); }}
 onDrop={(e) => {
 e.preventDefault();
 if (operationRef.current) return;
 setIsDragging(false);
 const droppedFile = e.dataTransfer.files?.[0];
 if (!droppedFile) return;
 const extension = droppedFile.name.toLowerCase();
 const isCSV = extension.endsWith('.csv');
 const isXLSX = extension.endsWith('.xlsx');
 if (isCSV || isXLSX) {
 setFile(droppedFile);
 setResult(null);
 } else {
 setFile(null);
 setResult(null);
 showError('Invalid Format', 'Please upload a valid CSV or XLSX manifest.');
 }
 }}
 className={cn(
 "group relative flex cursor-pointer flex-col items-center gap-3 rounded-none border border-dashed p-5 transition-colors focus-within:ring-2 focus-within:ring-ring",
  file ? "border-emerald-400 bg-emerald-500/5 hover:bg-emerald-500/10" :
  isDragging ? "border-border-strong bg-surface-highlight" :
   "border-border-strong bg-surface-0 hover:border-foreground-muted hover:bg-surface-1"
 )}
 >
 <input
 id="nas-import-file"
 type="file"
 disabled={isBusy}
 ref={fileInputRef}
 onChange={handleFileChange}
 accept=".csv,.xlsx"
 className="sr-only"
 />
 
 <div className={cn(
  "flex h-10 w-10 items-center justify-center rounded-none transition-colors",
  file ? "bg-emerald-500/20 text-emerald-500" : "border border-border bg-surface-1 text-muted-foreground"
 )}>
 {file ? <Checkmark size={18} /> : <Import size={18} />}
 </div>

 <div className="flex flex-col items-center text-center gap-0.5">
  <span className="max-w-[min(70vw,320px)] truncate text-[11px] font-bold text-foreground" title={file?.name}>
 {file ? file.name : "Select infrastructure manifest"}
 </span>
  <span className="text-[10px] font-medium text-muted-foreground">
 {file 
 ? `Ready for ingestion (${(file.size / 1024).toFixed(1)} KB)`
 : "CSV/XLSX · maximum 2 MB and 1,000 rows"
  }
  </span>
  </div>
  </label>

  <div className="flex items-center gap-3 rounded-none border border-border bg-surface-1 p-3">
 {/* [2026-05-18] engineer@sistem.id
 CHANGE : Upgraded Checkbox component to size='sm' with custom boxClassName and checkClassName overrides.
 REASON : Fix default loud blue styling and outer layout squishing by letting the custom component handle size, using a premium zinc-300 fill on check with dark check icon.
 IMPACT : Import modal checkbox UI alignment and colors.
 REF : NOC-OPERATIONAL-REDSIGN */}
 <Checkbox
 id="skip-duplicates"
 disabled={isBusy}
 size="sm"
 checked={skipDuplicates}
 onCheckedChange={(val) => setSkipDuplicates(!!val)}
  boxClassName="rounded-none border-border-strong bg-surface-0 peer-checked:border-action-primary peer-checked:bg-action-primary"
  checkClassName="text-action-primary-foreground stroke-[3]"
 />
 <div className="flex flex-col">
  <Label htmlFor="skip-duplicates" className="cursor-pointer text-[11px] font-semibold text-foreground">
 Integrity protection policy
 </Label>
  <span className="mt-1 text-[10px] font-medium text-muted-foreground">Skip existing infrastructure records</span>
 </div>
 </div>
 </div>

 {/* Right Panel: Templates & Guidelines (col-span-2) */}
 <div className="space-y-4 md:col-span-2 md:border-l md:border-border md:pl-5">
 <div className="space-y-1">
 <h3 className="text-[13px] font-semibold text-foreground tracking-tight">Import templates</h3>
  <p className="text-[11px] font-medium text-muted-foreground">Download standardized schemas.</p>
 </div>

 <div className="grid grid-cols-1 gap-2">
 <button 
 type="button"
 onClick={() => handleDownloadTemplate('xlsx')}
  className="p-2.5 bg-surface-0 border border-border hover:border-border-strong hover:bg-surface-1 transition-colors flex items-center gap-3 group rounded-none cursor-pointer text-left outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
 >
   <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-none border border-border bg-surface-1 text-muted-foreground transition-colors group-hover:border-border-strong group-hover:text-foreground">
 <List size={16} />
 </div>
 <div className="flex flex-col min-w-0">
  <span className="truncate text-[11px] font-semibold text-foreground">Excel template (.xlsx)</span>
  <span className="truncate text-[10px] font-medium text-muted-foreground">Recommended format</span>
 </div>
 </button>
 
 <button 
 type="button"
 onClick={() => handleDownloadTemplate('csv')}
  className="p-2.5 bg-surface-0 border border-border hover:border-border-strong hover:bg-surface-1 transition-colors flex items-center gap-3 group rounded-none cursor-pointer text-left outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
 >
   <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-none border border-border bg-surface-1 text-muted-foreground transition-colors group-hover:border-border-strong group-hover:text-foreground">
 <List size={16} />
 </div>
 <div className="flex flex-col min-w-0">
  <span className="truncate text-[11px] font-semibold text-foreground">CSV template (.csv)</span>
  <span className="truncate text-[10px] font-medium text-muted-foreground">Interchange text format</span>
 </div>
 </button>
 </div>

  <div className="flex gap-2 rounded-none border border-border bg-surface-1 p-3">
  <div className="h-fit shrink-0 text-muted-foreground">
 <Idea size={12} />
 </div>
 <div className="space-y-0.5 text-left">
  <h5 className="block text-[10px] font-semibold text-foreground">Unique address policy</h5>
  <p className="text-[10px] font-medium leading-normal text-muted-foreground">
 The registry enforces unique constraints on NAS IP addresses to prevent routing conflicts.
 </p>
 </div>
 </div>
 </div>
 </div>
 ) : (
 <div>
  <div className="overflow-hidden rounded-none border border-border bg-surface-1">
  <div className="flex items-center justify-between border-b border-border bg-surface-1 px-6 py-4">
   <span className="text-[12px] font-semibold text-foreground">Import results</span>
 </div>
   <div className="grid grid-cols-2 gap-px bg-border sm:grid-cols-4">
  <div className="flex flex-col items-center gap-1 bg-surface-1 p-4">
  <span className="text-[10px] font-semibold text-muted-foreground">Total</span>
  <span className="text-xl font-mono font-semibold tabular-nums text-foreground">{result.total_rows}</span>
 </div>
  <div className="flex flex-col items-center gap-1 bg-surface-1 p-4">
  <span className="text-[10px] font-semibold text-muted-foreground">Created</span>
  <span className="text-xl font-mono font-semibold tabular-nums text-foreground">{result.created}</span>
 </div>
  <div className="flex flex-col items-center gap-1 bg-surface-1 p-4">
  <span className="text-[10px] font-semibold text-muted-foreground">Skipped</span>
  <span className="text-xl font-mono font-semibold tabular-nums text-foreground">{result.skipped}</span>
 </div>
  <div className="flex flex-col items-center gap-1 bg-surface-1 p-4">
  <span className="text-[10px] font-semibold text-muted-foreground">Failed</span>
  <span className="text-xl font-mono font-semibold tabular-nums text-foreground">{result.failed}</span>
 </div>
 </div>

 {result.errors.length > 0 && (
  <div className="border-t border-border">
  <p role="alert" className="border-b border-rose-500/20 bg-rose-500/5 px-4 py-2 text-[11px] font-medium text-foreground sm:px-6">
 {result.created > 0
   ? `${result.created} rows were created and ${result.failed} failed. Correct the listed rows before retrying.`
   : 'No rows were created. Correct the listed rows and retry the file.'}
 </p>
  <div className="max-h-[180px] overflow-auto custom-scrollbar">
  <table className="min-w-[520px] w-full text-left">
  <thead className="sticky top-0 z-10 border-b border-border bg-surface-1">
 <tr>
  <th className="px-4 py-2 text-[10px] font-semibold text-muted-foreground">Row</th>
  <th className="px-4 py-2 text-[10px] font-semibold text-muted-foreground">Asset</th>
  <th className="px-4 py-2 text-[10px] font-semibold text-muted-foreground">Exception detail</th>
 </tr>
 </thead>
  <tbody className="divide-y divide-border">
 {result.errors.map((err, i) => (
 <tr key={i} className="hover:bg-rose-500/5 transition-colors">
  <td className="px-4 py-2 text-[10px] font-mono text-muted-foreground">#{err.row}</td>
  <td className="px-4 py-2 text-[10px] font-semibold text-foreground">{err.nasname}</td>
  <td className="px-4 py-2 text-[10px] font-medium text-foreground-secondary">{err.error}</td>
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
 <h3 className="text-[13px] font-semibold tracking-tight text-foreground">Export NAS inventory</h3>
 <p className="text-[11px] text-muted-foreground font-medium">Download the current registry for analysis or backup.</p>
 </div>

  <div className="flex flex-col items-center gap-4 rounded-none border border-border bg-surface-1 p-8">
  <div className="flex h-10 w-10 items-center justify-center rounded-none border border-border bg-surface-0 text-muted-foreground">
 <Export size={18} />
 </div>
 <div className="text-center space-y-0.5">
 <span className="text-[11px] font-semibold text-foreground">NAS inventory export</span>
  <p className="max-w-[340px] text-[11px] font-medium text-muted-foreground">
 Generates an XLSX file for the full registered inventory, including configuration and placement fields. Current table filters do not limit this export.
 </p>
 </div>
 <Button 
 onClick={handleExport}
 disabled={isBusy}
 isLoading={isExporting}
  variant="default"
  size="sm"
   className="h-9 px-6 text-[11px] font-semibold"
 >
 {isExporting ? 'Generating export...' : 'Generate XLSX Manifest'}
 </Button>
 </div>

 <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
  <div className="flex items-center gap-3 rounded-none border border-border bg-surface-1 p-3">
 <Checkmark size={14} className="text-emerald-500 shrink-0" />
 <div className="space-y-0.5 text-left">
  <span className="block text-[11px] font-semibold text-foreground">Registry fields</span>
  <span className="text-[10px] font-medium leading-normal text-muted-foreground">Identity, placement, and monitoring configuration</span>
 </div>
 </div>
  <div className="flex items-center gap-3 rounded-none border border-border bg-surface-1 p-3">
 <Warning size={14} className="text-rose-500 shrink-0" />
 <div className="space-y-0.5 text-left">
  <span className="block text-[11px] font-semibold text-foreground">Secret masking</span>
  <span className="text-[10px] font-medium leading-normal text-muted-foreground">RADIUS secrets are masked by default</span>
 </div>
 </div>
 </div>
 </div>
 )}
 </div>

 {/* WinBox Style Action Footer */}
 <div className="flex min-h-[52px] shrink-0 flex-wrap items-center justify-end gap-2 border-t border-border bg-surface-0 px-4 py-2 sm:px-5">
 {activeTab === 'import' && !result && (
 <>
 <Button
 onClick={() => handleClose()}
 disabled={isBusy}
  variant="outline"
  size="sm"
  className="h-8 px-4 text-[11px] font-bold"
 >
 Cancel
 </Button>
 <Button
 onClick={handleUpload}
 disabled={!file || isBusy}
 isLoading={isUploading}
  variant="default"
  size="sm"
  className="h-8 px-5 text-[11px] font-bold"
 >
 Execute Import
 </Button>
 </>
 )}
 {activeTab === 'import' && (result?.errors.length ?? 0) > 0 && (
 <Button
 onClick={() => setResult(null)}
 variant="outline"
 size="sm"
 className="h-8 px-4 text-[11px] font-bold"
 >
 Review and retry
 </Button>
 )}
 {(activeTab !== 'import' || result) && (
 <Button
 disabled={isBusy}
 onClick={() => {
 if (operationRef.current) return;
 if (result) {
 setResult(null);
 setFile(null);
 }
 onClose();
 }}
  variant="default"
  size="sm"
  className="h-8 px-5 text-[11px] font-bold"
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
