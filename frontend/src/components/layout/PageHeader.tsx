// [DATE: 2026-09-17] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Normalize the shared page header surface and typography contract.
// REASON  : Route headers mixed legacy zinc colors with the enterprise token layer.
// IMPACT  : Shared page headers only; route structure and navigation behavior remain unchanged.
// REF     : UI-CONSISTENCY-AUDIT-2026-09-17

// [DATE: 2026-08-28] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Render the primary page title with a native h1 element.
// REASON  : A styled div with an ARIA heading role was not a semantic document heading and weakened heading-based navigation.
// IMPACT  : Shared page-header semantics, accessibility, and E2E heading discovery.
// REF     : CNIAP-0155

// [2026-05-18] engineer@sistem.id
// CHANGE : Refactored PageHeader to use standard Carbon Icons and React.ElementType instead of legacy icon.
// REASON : Eliminate the retired icon dependency and establish single Carbon Icons standard across the workspace.
// IMPACT : Global PageHeader layout and imports
// REF : none

import React from 'react';
import { ChevronRight, Home } from '@/lib/icons/carbon';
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

// [DATE: 2026-09-16] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Align the shared page header with the NAS enterprise control surface and remove the entrance animation from route headers.
// REASON  : Route pages used an oversized shadowed header and a Framer Motion mount effect that added visual noise and avoidable first-render work.
// IMPACT  : Shared frontend page-header layout, breadcrumb accessibility, and route-render performance; API contracts are unchanged.
// REF     : UI-AUDIT-NAS-BASELINE-2026-09-16
export function PageHeader({
 title,
 subtitle,
 icon: Icon,
 breadcrumbs,
 actions,
 className
}: PageHeaderProps) {
 return (
  <div className={cn('mb-5', className)}>
   {breadcrumbs && breadcrumbs.length > 0 && (
    <nav aria-label="Breadcrumb" className="mb-3 px-1 text-xs font-medium tracking-tight text-muted-foreground">
     <ol className="flex flex-wrap items-center gap-1.5">
      <li>
       <Link
        to="/dashboard"
        className="inline-flex items-center gap-1.5 transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
       >
        <Home className="h-3.5 w-3.5" aria-hidden="true" />
        Dashboard
       </Link>
      </li>
      {breadcrumbs.map((item, index) => {
       const isCurrent = index === breadcrumbs.length - 1;

       return (
        <li key={`${item.label}-${index}`} className="inline-flex items-center gap-1.5">
         <ChevronRight className="h-3 w-3 text-muted-foreground/60" aria-hidden="true" />
         {item.href && !isCurrent ? (
          <Link
           to={item.href}
           className="transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
          >
           {item.label}
          </Link>
         ) : (
          <span className={cn(isCurrent ? 'text-foreground-secondary' : 'text-muted-foreground')} aria-current={isCurrent ? 'page' : undefined}>
           {item.label}
          </span>
         )}
        </li>
       );
      })}
     </ol>
    </nav>
   )}

    <div data-ui-contract="page-header" className="relative flex flex-col gap-4 border border-border bg-surface-1 rounded-none px-4 py-4 md:flex-row md:items-center md:justify-between md:px-5">
    <div className="flex min-w-0 items-start gap-3 md:items-center">
     {Icon && (
      <div className="flex h-9 w-9 shrink-0 items-center justify-center border border-border bg-surface-2" aria-hidden="true">
       <Icon className="h-5 w-5 text-muted-foreground" />
      </div>
     )}
     <div className="min-w-0 space-y-1">
      <h1 className="flex items-center gap-3 truncate text-base font-semibold tracking-tight text-foreground md:text-lg">
       {title}
      </h1>
      {subtitle && (
       <div className="max-w-3xl text-xs font-medium leading-relaxed text-muted-foreground">
        {subtitle}
       </div>
      )}
     </div>
    </div>

    {actions && (
     <div className="flex w-full flex-wrap items-center gap-2 md:w-auto md:shrink-0">
      {actions}
     </div>
    )}
   </div>
  </div>
 );
}
