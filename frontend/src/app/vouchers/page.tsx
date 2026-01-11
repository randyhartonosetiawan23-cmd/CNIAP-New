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
import { PageContainer, PageHeader } from "@/components/ui/PageContainer";
import { VoucherGenerator } from "@/components/features/vouchers/VoucherGenerator";

export default function VouchersPage() {
    return (
        <PageContainer fullWidth>
            <PageHeader
                title="Voucher Manager"
                description="Design, generate, and print high-speed access vouchers."
            />
            <VoucherGenerator />
        </PageContainer>
    );
}
