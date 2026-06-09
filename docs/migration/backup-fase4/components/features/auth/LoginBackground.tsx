/**
 * ============================================================================
 * CNIAP ENTERPRISE - CINEMATIC BACKGROUND ENGINE
 * ============================================================================
 * [TANGGAL: 2026-04-30] engineer@sistem.id
 * 
 * PERUBAHAN: Isolasi mesin latar belakang untuk optimasi performa kompilasi.
 * ALASAN   : Mengurangi beban parsing pada halaman login utama.
 * ============================================================================
 */

"use client";

import React, { memo } from "react";
import { motion } from "framer-motion";

export const LoginBackground = memo(() => {
    return (
        <div className="fixed inset-0 z-0 overflow-hidden pointer-events-none">
            {/* Mesh Gradient Base - Sophisticated Onyx */}
            <div className="absolute inset-0 bg-[#0a0a0b]" />
            <div className="absolute inset-0 bg-[radial-gradient(circle_at_50%_-20%,rgba(139,92,246,0.08),transparent_70%)]" />
            
            {/* Very Subtle Deep Glows */}
            <motion.div 
                animate={{ 
                    opacity: [0.1, 0.15, 0.1]
                }}
                transition={{ duration: 10, repeat: Infinity, ease: "easeInOut" }}
                className="absolute top-[-20%] left-[-10%] w-[800px] h-[800px] bg-violet-500/5 rounded-full blur-[160px]" 
            />

            {/* Grid Overlay - Ultra Subtle */}
            <div
                className="absolute inset-0 bg-[linear-gradient(to_right,rgba(255,255,255,0.02)_1px,transparent_1px),linear-gradient(to_bottom,rgba(255,255,255,0.02)_1px,transparent_1px)] bg-[size:4rem_4rem]"
                style={{ maskImage: "radial-gradient(circle at 50% 50%, black, transparent)" }}
            />

            {/* Noise/Grain Texture for "Premium" feel */}
            <div className="absolute inset-0 opacity-[0.02] pointer-events-none mix-blend-overlay bg-[url('https://grainy-gradients.vercel.app/noise.svg')]" />

            {/* Scanline Effect */}
            <div className="scanline" />
        </div>
    );
});

LoginBackground.displayName = "LoginBackground";
