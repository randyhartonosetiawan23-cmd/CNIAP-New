// [DATE: 2026-09-16] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Remove the default float-in animation from the shared page container.
// REASON  : All routed pages incurred the same entrance motion, increasing visual noise and avoidable paint work in the enterprise shell.
// IMPACT  : Shared page-container rendering only; spacing and width contracts remain unchanged.
// REF     : UI-AUDIT-NAS-BASELINE-2026-09-16

import { cn } from "@/lib/utils";
import React from "react";

interface PageContainerProps extends React.HTMLAttributes<HTMLDivElement> {
 fullWidth?: boolean;
 noPadding?: boolean;
}

export const PageContainer: React.FC<PageContainerProps> = ({
 fullWidth = false,
 noPadding = false,
 className,
 children,
 ...props
}) => {
 return (
 <div
 className={cn(
 "mx-auto flex w-full flex-col gap-4 md:gap-6",
 !noPadding && "px-4 py-4 sm:px-5 md:px-6 md:py-6",
 !fullWidth && "max-w-[1920px]",
 className
 )}
 {...props}
 >
 {children}
 </div>
 );
};
