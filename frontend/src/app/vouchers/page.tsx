"use client";

/**
 * ═══════════════════════════════════════════════════════════════════════════
 * CNIAP - Voucher Management
 * ═══════════════════════════════════════════════════════════════════════════
 * 
 * Hotspot voucher generation and printing system with:
 * - Batch voucher generation
 * - Customizable templates and pricing
 * - Print-ready output
 * 
 * @module pages/vouchers
 * @author CNIAP Team
 */

import React from "react";
import { PageContainer } from '@/components/ui/PageContainer';
import { PageHeader } from '@/components/layout/PageHeader';
import { VoucherGenerator } from "@/components/features/vouchers/VoucherGenerator";
import { Ticket } from "lucide-react";

export default function VouchersPage() {
    return (
        <PageContainer fullWidth>
            <PageHeader
                title="Voucher Manager"
                subtitle="Design, generate, and print high-speed access vouchers."
                icon={Ticket}
                breadcrumbs={[{ label: 'Billing' }, { label: 'Vouchers' }]}
            />
            <VoucherGenerator />
        </PageContainer>
    );
}
