/**
 * ═══════════════════════════════════════════════════════════════════════════
 * MODERN PAGE HEADER COMPONENT - PREMIUM EDITION
 * ═══════════════════════════════════════════════════════════════════════════
 */

import React from 'react';
import { motion } from 'framer-motion';
import type { LucideIcon } from 'lucide-react';
import { ChevronRight, Home } from 'lucide-react';
import { cn } from '@/lib/utils';
import Link from 'next/link';

interface BreadcrumbItem {
  label: string;
  href?: string;
}

interface PageHeaderProps {
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  icon?: LucideIcon;
  breadcrumbs?: BreadcrumbItem[];
  actions?: React.ReactNode;
  className?: string;
}

export function PageHeader({
  title,
  subtitle,
  icon: Icon,
  breadcrumbs,
  actions,
  className
}: PageHeaderProps) {
  return (
    <motion.div
      initial={{ opacity: 0, y: -20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4, ease: "easeOut" }}
      className={cn('mb-8', className)}
    >
      {/* Breadcrumbs */}
      {breadcrumbs && breadcrumbs.length > 0 && (
        <div className="flex items-center gap-2 text-xs font-medium text-slate-500 mb-4 font-mono uppercase tracking-wider">
          <Link href="/dashboard" className="hover:text-cyan-400 transition-colors flex items-center">
            <Home className="w-3 h-3 mr-1" /> HOME
          </Link>
          {breadcrumbs.map((item, idx) => (
            <React.Fragment key={idx}>
              <ChevronRight className="w-3 h-3 text-slate-700" />
              {item.href ? (
                <Link
                  href={item.href}
                  className="hover:text-cyan-400 transition-colors"
                >
                  {item.label}
                </Link>
              ) : (
                <span className="text-slate-300">
                  {item.label}
                </span>
              )}
            </React.Fragment>
          ))}
        </div>
      )}

      {/* Main Header Row */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-white/5 pb-6">
        <div className="flex items-start md:items-center gap-5">
          {Icon && (
            <div className="p-3.5 rounded-xl bg-gradient-to-br from-cyan-500/10 to-blue-500/10 border border-white/5 text-cyan-400 shadow-lg shadow-cyan-900/20 shrink-0">
              <Icon className="w-7 h-7 drop-shadow-[0_0_8px_rgba(34,211,238,0.3)]" />
            </div>
          )}
          <div>
            <h1 className="text-3xl font-bold text-white tracking-tight flex items-center gap-3">
              {title}
            </h1>
            {subtitle && (
              <p className="text-sm text-slate-400 mt-1.5 max-w-2xl leading-relaxed">
                {subtitle}
              </p>
            )}
          </div>
        </div>

        {/* Actions Area */}
        {actions && (
          <div className="flex items-center gap-3 self-start md:self-center">
            {actions}
          </div>
        )}
      </div>
    </motion.div>
  );
}
