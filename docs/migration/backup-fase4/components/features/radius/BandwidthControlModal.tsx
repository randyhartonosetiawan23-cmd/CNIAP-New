/**
 * RADIUS Bandwidth Control Modal - CNIAP v2
 * 
 * Provides UI to change user bandwidth limit via CoA.
 */

import React, { useState } from 'react';
import { Modal, ModalBody, ModalFooter } from '@/components/ui/Modal';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Label } from '@/components/ui/Label';
import { useToast } from '@/context/ToastContext';
import { changeBandwidth } from '@/services/radius-api';
import { Gauge, Save, X } from 'lucide-react';

interface BandwidthControlModalProps {
    session: {
        username: string;
        nas_ip_address: string;
    };
    isOpen: boolean;
    onClose: () => void;
    onSuccess?: () => void;
}

export function BandwidthControlModal({
    session,
    isOpen,
    onClose,
    onSuccess,
}: BandwidthControlModalProps) {
    const [maxDown, setMaxDown] = useState<string>('10');
    const [maxUp, setMaxUp] = useState<string>('5');
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [validationError, setValidationError] = useState<string | null>(null);
    const { showSuccess, showError } = useToast();

    const parseBandwidth = (value: string): number | null => {
        const parsed = Number.parseFloat(value);
        if (!Number.isFinite(parsed) || parsed <= 0) return null;
        return parsed;
    };

    const handleApply = async () => {
        if (!session.nas_ip_address) {
            const message = "NAS IP address is required for CoA request.";
            setValidationError(message);
            showError("Validation Failed", message);
            return;
        }

        const down = parseBandwidth(maxDown);
        const up = parseBandwidth(maxUp);
        if (down === null || up === null) {
            const message = "Download and upload limits must be numbers greater than 0.";
            setValidationError(message);
            showError("Validation Failed", message);
            return;
        }

        setValidationError(null);
        setIsSubmitting(true);
        try {
            await changeBandwidth({
                username: session.username,
                nas_ip: session.nas_ip_address,
                max_down_kbps: down * 1024,
                max_up_kbps: up * 1024,
            });

            showSuccess("Success", `Bandwidth limit updated for ${session.username}`);
            onSuccess?.();
            onClose();
        } catch (err) {
            showError("Failed to update bandwidth", (err as Error).message);
        } finally {
            setIsSubmitting(false);
        }
    };

    return (
        <Modal isOpen={isOpen} onClose={onClose} title="Control Bandwidth">
            <ModalBody className="space-y-6 pt-2">
                <div className="flex items-center gap-4 p-4 rounded-xl bg-[rgba(6,182,212,0.05)] border border-[rgba(6,182,212,0.1)]">
                    <div className="w-12 h-12 rounded-full bg-[rgba(6,182,212,0.1)] flex items-center justify-center text-primary">
                        <Gauge className="w-6 h-6" />
                    </div>
                    <div>
                        <p className="text-sm font-bold text-white">{session.username}</p>
                        <p className="text-xs text-muted-foreground">{session.nas_ip_address}</p>
                    </div>
                </div>

                <div className="grid grid-cols-2 gap-6">
                    <div className="space-y-3">
                        <Label className="text-xs uppercase tracking-widest font-bold text-muted-foreground">Download Limit</Label>
                        <div className="relative">
                            <Input
                                type="number"
                                value={maxDown}
                                onChange={e => {
                                    setMaxDown(e.target.value);
                                    if (validationError) setValidationError(null);
                                }}
                                className="pr-12 h-12 bg-[rgba(2,6,23,0.5)] border-slate-800"
                                placeholder="0"
                                min="0"
                                step="0.1"
                            />
                            <span className="absolute right-4 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-500">Mbps</span>
                        </div>
                    </div>

                    <div className="space-y-3">
                        <Label className="text-xs uppercase tracking-widest font-bold text-muted-foreground">Upload Limit</Label>
                        <div className="relative">
                            <Input
                                type="number"
                                value={maxUp}
                                onChange={e => {
                                    setMaxUp(e.target.value);
                                    if (validationError) setValidationError(null);
                                }}
                                className="pr-12 h-12 bg-[rgba(2,6,23,0.5)] border-slate-800"
                                placeholder="0"
                                min="0"
                                step="0.1"
                            />
                            <span className="absolute right-4 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-500">Mbps</span>
                        </div>
                    </div>
                </div>

                {validationError && (
                    <p className="text-xs text-danger rounded-md border border-danger/40 bg-danger/10 px-3 py-2">
                        {validationError}
                    </p>
                )}

                <p className="text-[10px] text-muted-foreground italic">
                    * Limits are applied in real-time via RADIUS CoA (Change of Authorization).
                </p>
            </ModalBody>

            <ModalFooter>
                <Button variant="ghost" onClick={onClose} disabled={isSubmitting} className="h-10 px-6">
                    <X className="w-4 h-4 mr-2" /> Cancel
                </Button>
                <Button
                    variant="default"
                    onClick={handleApply}
                    disabled={isSubmitting}
                    className="h-10 px-6 bg-primary hover:bg-[rgba(6,182,212,0.9)] shadow-lg shadow-[rgba(6,182,212,0.2)]"
                >
                    {isSubmitting ? "Applying..." : <><Save className="w-4 h-4 mr-2" /> Apply Real-time</>}
                </Button>
            </ModalFooter>
        </Modal>
    );
}
