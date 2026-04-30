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
            {/* Mesh Gradient Base */}
            <div className="absolute inset-0 bg-[radial-gradient(circle_at_top,rgba(34,211,238,0.12),transparent_40%),linear-gradient(180deg,#020617_0%,#020617_60%,#030712_100%)]" />
            
            {/* Floating Orbs - Optimized Static/Subtle Animation */}
            <motion.div 
                animate={{ 
                    x: [0, 40, -20, 0], 
                    y: [0, -40, 20, 0] 
                }}
                transition={{ duration: 20, repeat: Infinity, ease: "linear" }}
                className="absolute top-[-10%] left-[-10%] w-[600px] h-[600px] bg-[rgba(79,70,229,0.1)] rounded-full blur-[120px]" 
            />
            <motion.div 
                animate={{ 
                    x: [0, -50, 30, 0], 
                    y: [0, 60, -30, 0] 
                }}
                transition={{ duration: 25, repeat: Infinity, ease: "linear" }}
                className="absolute bottom-[-15%] right-[-10%] w-[500px] h-[500px] bg-[rgba(8,145,178,0.1)] rounded-full blur-[100px]" 
            />

            {/* Grid Overlay */}
            <div
                className="absolute inset-0 bg-[linear-gradient(to_right,rgba(30,41,59,0.5)_1px,transparent_1px),linear-gradient(to_bottom,rgba(30,41,59,0.5)_1px,transparent_1px)] bg-[size:3.5rem_3.5rem] [mask-image:radial-gradient(ellipse_85%_70%_at_50%_50%,#000,transparent)]"
                style={{ opacity: "0.05" }}
            />

            {/* Scanline Effect */}
            <div className="scanline" />
        </div>
    );
});

LoginBackground.displayName = "LoginBackground";
