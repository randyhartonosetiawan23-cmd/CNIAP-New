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
                "mx-auto flex w-full flex-col gap-2 md:gap-3 animate-fade-in",
                !noPadding && "px-4 py-1 sm:px-5 md:px-6 md:py-1",
                !fullWidth && "max-w-[1600px]",
                className
            )}
            {...props}
        >
            {children}
        </div>
    );
};
