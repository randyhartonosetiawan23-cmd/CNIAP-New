"use client"

import * as React from "react"
import Image from "next/image"

import { cn } from "@/lib/utils"

interface AvatarProps extends React.HTMLAttributes<HTMLSpanElement> {
    src?: string | null
    alt?: string
    fallback?: string
    size?: "sm" | "md" | "lg" | "xl"
}

const sizeMap = {
    sm: "h-8 w-8 text-xs",
    md: "h-10 w-10 text-sm",
    lg: "h-12 w-12 text-base",
    xl: "h-16 w-16 text-lg",
}

const Avatar = React.forwardRef<HTMLSpanElement, AvatarProps>(
    ({ className, src, alt = "Avatar", fallback, size = "md", ...props }, ref) => {
        const [imageError, setImageError] = React.useState(false)

        const initials = fallback
            ? fallback.slice(0, 2).toUpperCase()
            : alt
                .split(" ")
                .map((n) => n[0])
                .join("")
                .slice(0, 2)
                .toUpperCase()

        return (
            <span
                ref={ref}
                className={cn(
                    "relative flex shrink-0 overflow-hidden rounded-full bg-muted",
                    sizeMap[size],
                    className
                )}
                {...props}
            >
                {src && !imageError ? (
                    <Image
                        src={src}
                        alt={alt}
                        fill
                        className="aspect-square h-full w-full object-cover"
                        onError={() => setImageError(true)}
                    />
                ) : (
                    <span className="flex h-full w-full items-center justify-center bg-[rgba(6,182,212,0.1)] text-primary font-medium">
                        {initials}
                    </span>
                )}
            </span>
        )
    }
)
Avatar.displayName = "Avatar"

export { Avatar }
