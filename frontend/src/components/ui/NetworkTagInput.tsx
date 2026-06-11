import React, { useState, useRef } from 'react';
import type { KeyboardEvent } from 'react';
import { Badge } from '@/components/ui/Badge';
import { X, ShieldAlert } from 'lucide-react';
import { cn } from '@/lib/utils';

interface NetworkTagInputProps {
    value: string; // comma-separated string e.g. "10.0.0.0/8,192.168.1.0/24"
    onChange: (value: string) => void;
    placeholder?: string;
    id?: string;
}

export function NetworkTagInput({ value, onChange, placeholder = "Add IP or CIDR (e.g. 10.200.0.0/24)...", id }: NetworkTagInputProps) {
    const [inputValue, setInputValue] = useState('');
    const [error, setError] = useState('');
    const inputRef = useRef<HTMLInputElement>(null);

    const tags = value ? value.split(',').map(t => t.trim()).filter(Boolean) : [];

    const isValidNetwork = (net: string) => {
        // Simple regex for IPv4 or IPv4 CIDR
        const ipv4CidrRegex = /^((25[0-5]|2[0-4][0-9]|[01]?[0-9][0-9]?)\.){3}(25[0-5]|2[0-4][0-9]|[01]?[0-9][0-9]?)(?:\/(?:[0-9]|[1-2][0-9]|3[0-2]))?$/;
        return ipv4CidrRegex.test(net);
    };

    const addTag = (newTag: string) => {
        const cleaned = newTag.trim();
        if (!cleaned) return;

        if (!isValidNetwork(cleaned)) {
            setError(`Invalid IP/CIDR format: ${cleaned}`);
            return;
        }

        if (tags.includes(cleaned)) {
            setError(`Network already exists`);
            return;
        }

        setError('');
        const newTags = [...tags, cleaned];
        onChange(newTags.join(','));
        setInputValue('');
    };

    const removeTag = (tagToRemove: string) => {
        const newTags = tags.filter(tag => tag !== tagToRemove);
        onChange(newTags.join(','));
    };

    const handleKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
        if (e.key === 'Enter' || e.key === ',') {
            e.preventDefault();
            addTag(inputValue);
        } else if (e.key === 'Backspace' && !inputValue && tags.length > 0) {
            // Remove the last tag on backspace if input is empty
            removeTag(tags[tags.length - 1]);
        }
    };

    const handleBlur = () => {
        if (inputValue) {
            addTag(inputValue);
        }
    };

    return (
        <div className="space-y-2">
            <div 
                className={cn(
                    "flex flex-wrap items-center gap-2 p-2 rounded-md border min-h-[42px] bg-background text-sm ring-offset-background transition-colors focus-within:outline-none focus-within:ring-2 focus-within:ring-ring focus-within:ring-offset-2 cursor-text",
                    error ? "border-destructive focus-within:ring-destructive" : "border-input"
                )}
                onClick={() => inputRef.current?.focus()}
            >
                {tags.map((tag, index) => {
                    const isAll = tag === "0.0.0.0/0";
                    return (
                        <Badge 
                            key={index} 
                            variant={isAll ? "destructive" : "secondary"}
                            className="gap-1 px-2 py-1 select-none font-mono"
                        >
                            {isAll && <ShieldAlert size={12} className="mr-0.5" />}
                            {tag}
                            <button
                                type="button"
                                onClick={(e) => {
                                    e.stopPropagation();
                                    removeTag(tag);
                                }}
                                className={cn(
                                    "ml-1 rounded-full p-0.5 hover:bg-black/20 focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2",
                                    isAll ? "text-destructive-foreground" : "text-secondary-foreground"
                                )}
                            >
                                <X size={12} />
                                <span className="sr-only">Remove {tag}</span>
                            </button>
                        </Badge>
                    );
                })}
                <input
                    ref={inputRef}
                    id={id}
                    type="text"
                    value={inputValue}
                    onChange={(e) => {
                        setInputValue(e.target.value);
                        setError('');
                    }}
                    onKeyDown={handleKeyDown}
                    onBlur={handleBlur}
                    placeholder={tags.length === 0 ? placeholder : "Add more..."}
                    className="flex-1 min-w-[120px] bg-transparent outline-none placeholder:text-muted-foreground font-mono text-sm"
                />
            </div>
            {error && <p className="text-sm text-destructive">{error}</p>}
            {tags.includes("0.0.0.0/0") && (
                <p className="text-xs text-destructive font-medium flex items-center gap-1.5 mt-1.5">
                    <ShieldAlert size={14} />
                    0.0.0.0/0 mengizinkan akses dari SEMUA jaringan. Gunakan dengan sangat hati-hati.
                </p>
            )}
        </div>
    );
}
