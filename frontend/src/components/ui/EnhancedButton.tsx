'use client';
import { forwardRef } from 'react';
import { Button, type ButtonProps } from '@/components/ui/Button';

// Re-export props for backward compatibility
interface EnhancedButtonProps extends ButtonProps {
    fullWidth?: boolean;
}

/**
 * @deprecated Use canonical <Button> from "@/components/ui/Button" instead.
 * EnhancedButton is now just a pass-through wrapper.
 */
export const EnhancedButton = forwardRef<HTMLButtonElement, EnhancedButtonProps>(
    ({ fullWidth, className, ...props }, ref) => {
        return (
            <Button
                ref={ref}
                className={`${fullWidth ? "w-full" : ""} ${className || ""}`}
                {...props}
            />
        );
    }
);

EnhancedButton.displayName = 'EnhancedButton';
export default EnhancedButton;
