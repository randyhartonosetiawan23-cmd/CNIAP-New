"use client";

import React from "react";
import { cn } from "@/lib/utils";
import { QrCode, Wifi } from "lucide-react";

interface VoucherTemplate {
    color: string;
    theme: 'modern' | 'classic' | 'minimal';
    showQr: boolean;
    showLogo: boolean;
    customText: string;
}

interface VoucherPreviewProps {
    template: VoucherTemplate;
    code?: string;
    profile?: string;
    duration?: string;
    className?: string;
}

export const VoucherPreview: React.FC<VoucherPreviewProps> = ({
    template,
    code = "1234-5678",
    profile = "High-Speed 50Mbps",
    duration = "24 Hours",
    className
}) => {
    return (
        <div className={cn(
            "relative w-80 h-40 rounded-2xl overflow-hidden shadow-2xl transition-all duration-300 transform hover:scale-105",
            "border border-[rgba(255,255,255,0.1)] select-none",
            className
        )}>
            {/* Background & Theme */}
            <div
                className="absolute inset-0 z-0"
                style={{
                    background: template.theme === 'modern'
                        ? `linear-gradient(135deg, color-mix(in srgb, ${template.color}, transparent 20%), color-mix(in srgb, ${template.color}, transparent 73%))`
                        : template.theme === 'minimal'
                            ? 'var(--color-surface)'
                            : `radial-gradient(circle at top right, ${template.color}, transparent)`
                }}
            />

            {/* Texture/Noise */}
            <div className="absolute inset-0 opacity-[0.1] bg-[url('https://grainy-gradients.vercel.app/noise.svg')]" />

            {/* Content */}
            <div className="relative z-10 flex h-full">
                {/* Left: Info */}
                <div className="flex-1 p-5 flex flex-col justify-between text-white">
                    <div className="flex items-center gap-2">
                        {template.showLogo && (
                            <Wifi className="w-5 h-5 opacity-[0.8]" />
                        )}
                        <span className="font-bold tracking-wider text-sm opacity-[0.9]">WIFI ACCESS</span>
                    </div>

                    <div className="space-y-1">
                        <p className="text-[10px] uppercase opacity-[0.6] tracking-widest">Voucher Code</p>
                        <div className="text-2xl font-mono font-bold tracking-wider text-white drop-shadow-md">
                            {code}
                        </div>
                    </div>

                    <div className="flex items-center gap-3 text-[10px] font-medium opacity-[0.7]">
                        <span className="bg-[rgba(255,255,255,0.2)] px-1.5 py-0.5 rounded">{profile}</span>
                        <span>{duration}</span>
                    </div>
                </div>

                {/* Right: QR or Decore */}
                <div className={cn(
                    "w-25 flex items-center justify-center relative",
                    template.theme === 'classic' ? "border-l border-[rgba(255,255,255,0.2)] border-dashed" : ""
                )}>
                    {/* Tear Line visual (Circles) */}
                    <div className="absolute -left-1.5 top-0 bottom-0 flex flex-col justify-between py-2">
                        {[...Array(6)].map((_, i) => (
                            <div key={i} className="w-3 h-3 rounded-full bg-background" />
                        ))}
                    </div>

                    {template.showQr ? (
                        <div className="bg-white p-1.5 rounded-lg shadow-inner">
                            <QrCode className="w-16 h-16 text-black" />
                        </div>
                    ) : (
                        <div className="text-center opacity-[0.3] rotate-90 whitespace-nowrap text-xs font-mono">
                            Running the Future
                        </div>
                    )}
                </div>
            </div>

            {/* Bottom Text */}
            {template.customText && (
                <div className="absolute bottom-1 left-5 right-20 text-[8px] text-[rgba(255,255,255,0.4)] truncate">
                    {template.customText}
                </div>
            )}
        </div>
    );
};
