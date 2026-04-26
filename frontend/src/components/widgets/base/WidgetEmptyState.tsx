/**
 * Enhanced Widget Empty State Component - CNIAP v2
 * 
 * Professional empty states with actionable CTAs
 */

import React from 'react';
import { cn } from '@/lib/utils';
import { motion } from 'framer-motion';
import {
  FileSearch,
  Database,
  Activity,
  AlertCircle,
  Settings,
  type LucideIcon,
} from 'lucide-react';
import { Button } from '@/components/ui/Button';

interface WidgetEmptyStateProps {
  variant?: 'no-data' | 'no-results' | 'offline' | 'disabled' | 'error';
  title?: string;
  message?: string;
  icon?: LucideIcon;
  action?: {
    label: string;
    onClick: () => void;
    icon?: LucideIcon;
  };
  secondaryAction?: {
    label: string;
    onClick: () => void;
    icon?: LucideIcon;
  };
  className?: string;
}

const variantConfig = {
  'no-data': {
    icon: Database,
    title: 'No Data Available',
    message: 'Data will appear here once it becomes available',
    iconColor: 'text-blue-500',
    bgColor: 'bg-blue-500/10',
  },
  'no-results': {
    icon: FileSearch,
    title: 'No Results Found',
    message: 'Try adjusting your filters or search criteria',
    iconColor: 'text-amber-500',
    bgColor: 'bg-amber-500/10',
  },
  'offline': {
    icon: Activity,
    title: 'Connection Lost',
    message: 'Unable to reach data source. Retrying...',
    iconColor: 'text-rose-500',
    bgColor: 'bg-[rgba(244,63,94,0.1)]',
  },
  'disabled': {
    icon: Settings,
    title: 'Widget Disabled',
    message: 'This widget is currently disabled in settings',
    iconColor: 'text-slate-500',
    bgColor: 'bg-[rgba(2,6,23,0.1)]',
  },
  'error': {
    icon: AlertCircle,
    title: 'Something Went Wrong',
    message: 'An error occurred while loading data',
    iconColor: 'text-rose-500',
    bgColor: 'bg-[rgba(244,63,94,0.1)]',
  },
};

export function WidgetEmptyState({
  variant = 'no-data',
  title: customTitle,
  message: customMessage,
  icon: CustomIcon,
  action,
  secondaryAction,
  className,
}: WidgetEmptyStateProps) {
  const config = variantConfig[variant];
  const Icon = CustomIcon || config.icon;
  const title = customTitle || config.title;
  const message = customMessage || config.message;

  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.95 }}
      animate={{ opacity: 1, scale: 1 }}
      transition={{ duration: 0.3 }}
      className={cn(
        'flex flex-col items-center justify-center text-center p-8 min-h-[200px]',
        className
      )}
    >
      {/* Icon with animated background */}
      <motion.div
        initial={{ scale: 0 }}
        animate={{ scale: 1 }}
        transition={{ delay: 0.1, type: 'spring', stiffness: 200 }}
        className={cn(
          'w-16 h-16 rounded-2xl flex items-center justify-center mb-4 relative overflow-hidden',
          config.bgColor
        )}
      >
        <motion.div
          className={cn('absolute inset-0', config.bgColor)}
          animate={{
            scale: [1, 1.2, 1],
            opacity: [0.5, 0.3, 0.5],
          }}
          transition={{
            duration: 2,
            repeat: Infinity,
            ease: 'easeInOut',
          }}
        />
        <Icon className={cn('w-8 h-8 relative z-10', config.iconColor)} />
      </motion.div>

      {/* Title */}
      <motion.h4
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.2 }}
        className="text-base font-semibold text-foreground mb-2"
      >
        {title}
      </motion.h4>

      {/* Message */}
      <motion.p
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.3 }}
        className="text-sm text-muted-foreground max-w-xs mb-6"
      >
        {message}
      </motion.p>

      {/* Actions */}
      {(action || secondaryAction) && (
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.4 }}
          className="flex items-center gap-3"
        >
          {action && (
            <Button
              onClick={action.onClick}
              variant="default"
              size="sm"
              className="gap-2"
            >
              {action.icon && <action.icon className="w-4 h-4" />}
              {action.label}
            </Button>
          )}
          {secondaryAction && (
            <Button
              onClick={secondaryAction.onClick}
              variant="outline"
              size="sm"
              className="gap-2"
            >
              {secondaryAction.icon && <secondaryAction.icon className="w-4 h-4" />}
              {secondaryAction.label}
            </Button>
          )}
        </motion.div>
      )}
    </motion.div>
  );
}

/**
 * Preset empty states for common scenarios
 */
export const EmptyStates = {
  NoData: (props: Partial<WidgetEmptyStateProps>) => (
    <WidgetEmptyState variant="no-data" {...props} />
  ),
  NoResults: (props: Partial<WidgetEmptyStateProps>) => (
    <WidgetEmptyState variant="no-results" {...props} />
  ),
  Offline: (props: Partial<WidgetEmptyStateProps>) => (
    <WidgetEmptyState variant="offline" {...props} />
  ),
  Disabled: (props: Partial<WidgetEmptyStateProps>) => (
    <WidgetEmptyState variant="disabled" {...props} />
  ),
  Error: (props: Partial<WidgetEmptyStateProps>) => (
    <WidgetEmptyState variant="error" {...props} />
  ),
};
