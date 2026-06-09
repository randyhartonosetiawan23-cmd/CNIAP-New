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
                "mx-auto flex w-full flex-col gap-4 md:gap-6 animate-float-in",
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
