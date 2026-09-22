// ============================================================
// CRITICAL CHANGE - MANDATORY REVIEW BEFORE MERGE/DEPLOY
// ============================================================
// [DATE: 2026-09-19] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE      : Close confirmation dialogs explicitly on backdrop pointer-down with idempotent cancellation.
// REASON      : The shared Radix overlay did not dismiss under the repository test environment's direct pointer event.
// RISK        : Backdrop interactions now invoke the existing cancellation path before Radix outside-dismiss handling.
// MITIGATION  : Revert this file; confirmation context regression tests cover cancel, confirm, loading, and backdrop behavior.
// TESTING     : Focused ConfirmationContext and full frontend unit tests.
// APPROVAL    : Pending repository review.
// REF         : RADIUS-SESSION-UI-A11Y-2026-09-19
// ============================================================

'use client';

import { 
  TrashCan, 
  WarningAlt, 
  Information, 
  Close, 
  Renew 
} from '@/lib/icons/carbon';
import React, { createContext, useCallback, useContext, useState } from 'react';
import { cn } from '@/lib/utils';
import { DialogPrimitive } from '@/components/ui/Dialog';

// [DATE: 2026-09-17] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Align the shared confirmation dialog with the neutral enterprise action and focus contracts.
// REASON  : The legacy provider used blue info actions, elevated hardcoded surfaces, and invisible keyboard focus.
// IMPACT  : Confirmation dialog presentation only; confirmation callbacks and severity behavior remain unchanged.
// REF     : UI-ACTION-TOKEN-2026-09-17

// =============================================================================
// CONFIRMATION DIALOG TYPES
// =============================================================================

type ConfirmationType = 'danger' | 'warning' | 'info';

interface ConfirmationOptions {
 title: string;
 message: string;
 confirmLabel?: string;
 cancelLabel?: string;
 type?: ConfirmationType;
 onConfirm: () => void | Promise<void>;
 onCancel?: () => void;
}

interface ConfirmationContextType {
 confirm: (options: ConfirmationOptions) => void;
 isOpen: boolean;
}

const ConfirmationContext = createContext<ConfirmationContextType | null>(null);

export function useConfirmation() {
 const context = useContext(ConfirmationContext);
 if (!context) {
 throw new Error('useConfirmation must be used within ConfirmationProvider');
 }
 return context;
}

// =============================================================================
// PROVIDER
// =============================================================================

export function ConfirmationProvider({ children }: { children: React.ReactNode }) {
 const [isOpen, setIsOpen] = useState(false);
  const [options, setOptions] = useState<ConfirmationOptions | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const cancellationRef = React.useRef<ConfirmationOptions | null>(null);

  const confirm = useCallback((opts: ConfirmationOptions) => {
  cancellationRef.current = null;
  setOptions(opts);
  setIsOpen(true);
 }, []);

 const handleConfirm = async () => {
 if (!options) return;

 setIsLoading(true);
 try {
 await options.onConfirm();
 } finally {
 setIsLoading(false);
 setIsOpen(false);
 setOptions(null);
 }
  };

  const handleCancel = () => {
  if (!options || cancellationRef.current === options) return;
  cancellationRef.current = options;
  options?.onCancel?.();
 setIsOpen(false);
 setOptions(null);
 };

 const typeConfig = {
 danger: {
 icon: TrashCan,
 iconBg: 'bg-red-500/10',
 iconColor: 'text-red-500',
 borderColor: 'border-red-500/20',
 confirmBtn: 'bg-red-600 hover:bg-red-700 text-white border-transparent',
 },
 warning: {
 icon: WarningAlt,
 iconBg: 'bg-amber-500/10',
 iconColor: 'text-amber-500',
 borderColor: 'border-amber-500/20',
 confirmBtn: 'bg-amber-600 hover:bg-amber-700 text-white border-transparent',
 },
 info: {
 icon: Information,
 iconBg: 'bg-blue-500/10',
 iconColor: 'text-blue-500',
 borderColor: 'border-blue-500/20',
 confirmBtn: 'bg-action-primary hover:bg-action-primary/90 text-action-primary-foreground border-border-strong',
 },
 };

 const config = options ? typeConfig[options.type || 'danger'] : typeConfig.danger;
 const IconComponent = config.icon;

 const value = React.useMemo(() => ({ confirm, isOpen }), [confirm, isOpen]);

 return (
 <ConfirmationContext.Provider value={value}>
 {children}

 {options && (
 <DialogPrimitive.Root open={isOpen} onOpenChange={(open) => { if (!open) handleCancel(); }}>
 <DialogPrimitive.Portal>
  <DialogPrimitive.Overlay
  data-testid="confirmation-backdrop"
  onPointerDown={handleCancel}
  className="fixed inset-0 z-[9999] bg-zinc-950/80 data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0"
  />
 <DialogPrimitive.Content
 data-testid="confirmation-dialog"
 aria-describedby={undefined}
  className="fixed left-[50%] top-[50%] z-[10000] w-[calc(100%-2rem)] max-w-[440px] translate-x-[-50%] translate-y-[-50%] bg-surface-1 border border-border shadow-panel rounded-none overflow-hidden outline-none duration-150 data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0"
 >
 {/* Header Section */}
 <div className="p-6 pb-2 flex items-start gap-4">
 <div className={cn("flex-shrink-0 flex items-center justify-center w-10 h-10 border rounded-sm", config.iconBg, config.borderColor)}>
 <IconComponent size={20} className={config.iconColor} />
 </div>
 <div className="flex-1 pt-0.5">
 <DialogPrimitive.Title className="text-[15px] font-bold text-white tracking-tight leading-none">
 {options.title}
 </DialogPrimitive.Title>
 <p className="text-[12px] text-zinc-300 mt-3 leading-relaxed">
 {options.message}
 </p>
 </div>
 <button
 type="button"
 onClick={handleCancel}
 aria-label="Close confirmation dialog"
 className="min-h-9 min-w-9 p-1.5 hover:bg-surface-highlight text-muted-foreground hover:text-foreground transition-colors rounded-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
 >
 <Close size={18} />
 </button>
 </div>

 {/* Actions Section - Compact NOC Style */}
 <div className="px-6 py-4 mt-4 flex flex-wrap gap-3 justify-end border-t border-border bg-surface-2">
 <button
 type="button"
 onClick={handleCancel}
 disabled={isLoading}
 className="h-9 px-5 text-[12px] font-bold text-foreground-secondary hover:text-foreground border border-border bg-surface-1 hover:bg-surface-highlight transition-colors disabled:opacity-50 rounded-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
 >
 {options.cancelLabel || 'Cancel'}
 </button>
 <button
 type="button"
 onClick={handleConfirm}
 disabled={isLoading}
 className={cn("h-9 px-5 text-[12px] font-bold border transition-colors flex items-center gap-2 disabled:opacity-50 rounded-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2", config.confirmBtn)}
 >
 {isLoading && (
 <Renew size={14} className="animate-spin" />
 )}
 {options.confirmLabel || 'Confirm'}
 </button>
 </div>
 </DialogPrimitive.Content>
 </DialogPrimitive.Portal>
 </DialogPrimitive.Root>
 )}
 </ConfirmationContext.Provider>
 );
}

// =============================================================================
// HELPER HOOK FOR COMMON CONFIRMATIONS
// =============================================================================

export function useDeleteConfirmation() {
 const { confirm } = useConfirmation();

 return (itemName: string, onConfirm: () => void | Promise<void>) => {
 confirm({
 title: `Delete ${itemName}?`,
 message: `This action cannot be undone. ${itemName} will be permanently removed.`,
 confirmLabel: 'Delete',
 type: 'danger',
 onConfirm,
 });
 };
}
