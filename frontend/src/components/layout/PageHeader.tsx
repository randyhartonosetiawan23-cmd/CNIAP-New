// [2026-05-01] Antigravity
// CHANGE  : Refactored PageHeader to use standard Zinc tokens and improved WCAG contrast
// REASON  : Eliminate hardcoded colors and professionalize the administrative interface
// IMPACT  : Global layout consistency
// REF     : UI-UX-PROFESSIONALIZATION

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
      initial={{ opacity: 0, y: -10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3, ease: "easeOut" }}
      className={cn('mb-8', className)}
    >
      {/* Breadcrumbs */}
      {breadcrumbs && breadcrumbs.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 text-[10px] font-bold text-zinc-500 mb-4 tracking-tight">
          <Link href="/dashboard" className="hover:text-zinc-100 transition-colors flex items-center">
            <Home className="w-3 h-3 mr-1.5" /> Dashboard
          </Link>
          {breadcrumbs.map((item, idx) => (
            <React.Fragment key={idx}>
              <ChevronRight className="w-3 h-3 text-zinc-700" />
              {item.href ? (
                <Link
                  href={item.href}
                  className="hover:text-zinc-100 transition-colors"
                >
                  {item.label}
                </Link>
              ) : (
                <span className="text-zinc-300">
                  {item.label}
                </span>
              )}
            </React.Fragment>
          ))}
        </div>
      )}

      {/* Main Header Row */}
      <div className="bg-zinc-900 border border-zinc-800 rounded-none relative overflow-hidden flex flex-col md:flex-row md:items-center justify-between gap-4 px-6 py-4">
        <div className="flex items-start md:items-center gap-5">
          {Icon && (
            <div className="p-2.5 rounded-lg bg-zinc-800 border border-zinc-700 text-zinc-100 shadow-sm shrink-0">
              <Icon className="w-6 h-6" />
            </div>
          )}
          <div className="space-y-1.5">
            <div 
              role="heading" 
              aria-level={1} 
              className="text-xl md:text-2xl font-bold text-zinc-100 tracking-tight flex items-center gap-3"
            >
              {title}
            </div>
            {subtitle && (
              <div className="text-[12px] font-medium text-zinc-400 max-w-3xl leading-relaxed">
                {subtitle}
              </div>
            )}
          </div>
        </div>

        {/* Actions Area */}
        {actions && (
          <div className="flex flex-wrap items-center gap-3 self-start md:self-center w-full md:w-auto">
            {actions}
          </div>
        )}
      </div>
    </motion.div>
  );
}

