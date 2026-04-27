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
      <div className="surface-panel enterprise-grid relative overflow-hidden flex flex-col md:flex-row md:items-center justify-between gap-4 px-5 md:px-6 py-5 md:py-6">
        <div className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-[rgba(6,182,212,0.4)] to-transparent" />
        <div className="flex items-start md:items-center gap-5">
          {Icon && (
            <div className="p-3 rounded-xl bg-gradient-to-br from-[rgba(6,182,212,0.2)] to-info/20 border border-[rgba(6,182,212,0.3)] text-primary shadow-lg shadow-[rgba(6,182,212,0.2)] shrink-0">
              <Icon className="w-6 h-6 drop-shadow-[0_0_8px_rgba(34,211,238,0.3)]" />
            </div>
          )}
          <div>
            <div 
              role="heading" 
              aria-level={1} 
              className="text-2xl md:text-3xl font-semibold text-foreground tracking-tight flex items-center gap-3"
            >
              {title}
            </div>
            {subtitle && (
              <div className="text-sm text-muted-foreground mt-1.5 max-w-3xl leading-relaxed">
                {subtitle}
              </div>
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
