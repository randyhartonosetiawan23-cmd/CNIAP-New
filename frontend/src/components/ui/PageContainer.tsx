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
                "flex flex-col gap-6 w-full mx-auto animate-fade-in",
                !noPadding && "p-4 md:p-8",
                !fullWidth && "max-w-7xl",
                className
            )}
            {...props}
        >
            {children}
        </div>
    );
};
