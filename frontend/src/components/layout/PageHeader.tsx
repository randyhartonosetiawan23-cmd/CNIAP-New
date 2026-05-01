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
        <div className="flex flex-wrap items-center gap-2 text-xs font-medium text-muted-foreground mb-4 font-mono uppercase tracking-[0.14em]">
          <Link href="/dashboard" className="hover:text-primary transition-colors flex items-center">
            <Home className="w-3 h-3 mr-1" /> HOME
          </Link>
          {breadcrumbs.map((item, idx) => (
            <React.Fragment key={idx}>
              <ChevronRight className="w-3 h-3 text-muted-foreground/60" />
              {item.href ? (
                <Link
                  href={item.href}
                  className="hover:text-primary transition-colors"
                >
                  {item.label}
                </Link>
              ) : (
                <span className="text-foreground/85">
                  {item.label}
                </span>
              )}
            </React.Fragment>
          ))}
        </div>
      )}

      {/* Main Header Row */}
      <div className="bg-[#111318] border border-[#1f2230] rounded-md relative overflow-hidden flex flex-col md:flex-row md:items-center justify-between gap-4 px-5 md:px-6 py-4 md:py-5 shadow-2xl">
        <div className="flex items-start md:items-center gap-4">
          {Icon && (
            <div className="p-2.5 rounded bg-blue-600/10 border border-blue-500/20 text-blue-500 shadow-lg shrink-0">
              <Icon className="w-5 h-5 drop-shadow-md" />
            </div>
          )}
          <div>
            <div 
              role="heading" 
              aria-level={1} 
              className="text-xl md:text-2xl font-bold text-zinc-100 tracking-tight flex items-center gap-3"
            >
              {title}
            </div>
            {subtitle && (
              <div className="text-[11px] font-medium uppercase tracking-wider text-zinc-500 mt-1 max-w-3xl leading-relaxed">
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
