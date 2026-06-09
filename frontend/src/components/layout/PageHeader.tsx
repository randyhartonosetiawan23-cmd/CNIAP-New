// [2026-05-18] engineer@sistem.id
// CHANGE  : Refactored PageHeader to use standard Carbon Icons and React.ElementType instead of legacy lucide-react.
// REASON  : Eliminate lucide-react dependency and establish single Carbon Icons standard across the workspace.
// IMPACT  : Global PageHeader layout and imports
// REF     : none

import React from 'react';
import { motion } from 'framer-motion';
import { ChevronRight, Home } from '@carbon/icons-react';
import { cn } from '@/lib/utils';
import { Link } from 'react-router';

interface BreadcrumbItem {
  label: string;
  href?: string;
}

interface PageHeaderProps {
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  icon?: React.ElementType;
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
        <div className="flex flex-wrap items-center gap-2 text-[11px] font-bold text-zinc-600 mb-5 tracking-tight px-1">
          <Link to="/dashboard" className="hover:text-zinc-300 transition-colors flex items-center">
            <Home className="w-3.5 h-3.5 mr-2" /> Dashboard
          </Link>
          {breadcrumbs.map((item, idx) => (
            <React.Fragment key={idx}>
              <ChevronRight className="w-3 h-3 text-zinc-800" />
              {item.href ? (
                <Link
                  to={item.href}
                  className="hover:text-zinc-300 transition-colors"
                >
                  {item.label}
                </Link>
              ) : (
                <span className="text-zinc-400">
                  {item.label}
                </span>
              )}
            </React.Fragment>
          ))}
        </div>
      )}

      {/* Main Header Row */}
      <div className="bg-zinc-900 border border-zinc-800 rounded-none relative overflow-hidden flex flex-col md:flex-row md:items-center justify-between gap-6 px-7 py-5 shadow-2xl">
        <div className="flex items-start md:items-center gap-6">
          {Icon && (
            <div className="p-2.5 rounded-none bg-zinc-950 border border-zinc-800 shadow-sm shrink-0">
              <Icon className="w-6 h-6 text-zinc-100" />
            </div>
          )}
          <div className="space-y-2">
            <div 
              role="heading" 
              aria-level={1} 
              className="text-xl md:text-2xl font-bold text-zinc-100 tracking-tighter flex items-center gap-4"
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

