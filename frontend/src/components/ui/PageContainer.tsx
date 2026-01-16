import { cn } from "@/lib/utils";
import React from "react";

interface PageContainerProps extends React.HTMLAttributes<HTMLDivElement> {
    fullWidth?: boolean;
}

export const PageContainer: React.FC<PageContainerProps> = ({
    fullWidth = false,
    className,
    children,
    ...props
}) => {
    return (
        <div
            className={cn(
                "flex flex-col gap-6 p-4 md:p-8 w-full mx-auto animate-fade-in",
                !fullWidth && "max-w-7xl",
                className
            )}
            {...props}
        >
            {children}
        </div>
    );
};

export const PageHeader: React.FC<{
    title: React.ReactNode;
    description?: React.ReactNode;
    actions?: React.ReactNode;
    className?: string;
}> = ({ title, description, actions, className }) => (
    <div className={cn("flex flex-col md:flex-row md:items-center justify-between gap-4 mb-2", className)}>
        <div className="space-y-1">
            <h1 className="text-2xl md:text-3xl font-bold bg-clip-text text-transparent bg-linear-to-r from-foreground to-foreground-muted">
                {title}
            </h1>
            {description && (
                <div className="text-sm text-foreground-muted max-w-2xl">
                    {description}
                </div>
            )}
        </div>
        {actions && (
            <div className="flex items-center gap-2">
                {actions}
            </div>
        )}
    </div>
);
