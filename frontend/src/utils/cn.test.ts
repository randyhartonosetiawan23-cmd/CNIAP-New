/**
 * Tests for cn.ts
 * Verifies Tailwind class-merging via clsx + tailwind-merge
 */

import { describe, it, expect } from 'vitest';
import { cn } from './cn';

describe('cn', () => {
    it('returns empty string for no arguments', () => {
        expect(cn()).toBe('');
    });

    it('returns a single class unchanged', () => {
        expect(cn('text-red-500')).toBe('text-red-500');
    });

    it('joins multiple classes with a space', () => {
        expect(cn('px-4', 'py-2')).toBe('px-4 py-2');
    });

    it('filters out falsy values (false)', () => {
        expect(cn('block', false && 'hidden')).toBe('block');
    });

    it('filters out falsy values (undefined)', () => {
        expect(cn('block', undefined)).toBe('block');
    });

    it('filters out falsy values (null)', () => {
        expect(cn('block', null)).toBe('block');
    });

    it('includes only truthy conditional classes', () => {
        const active = true;
        const disabled = false;
        expect(cn('btn', active && 'btn-active', disabled && 'btn-disabled')).toBe(
            'btn btn-active'
        );
    });

    it('deduplicates conflicting Tailwind classes — last wins (twMerge)', () => {
        expect(cn('bg-red-500', 'bg-blue-500')).toBe('bg-blue-500');
    });

    it('deduplicates conflicting padding classes', () => {
        expect(cn('p-4', 'p-8')).toBe('p-8');
    });

    it('deduplicates conflicting text-size classes', () => {
        expect(cn('text-sm', 'text-lg')).toBe('text-lg');
    });

    it('accepts array inputs via clsx spread', () => {
        expect(cn(['px-4', 'py-2'])).toBe('px-4 py-2');
    });

    it('accepts object inputs (clsx conditional object syntax)', () => {
        expect(cn({ 'font-bold': true, 'font-normal': false })).toBe('font-bold');
    });

    it('merges mixed array/string/object arguments', () => {
        expect(cn(['px-4'], 'py-2', { 'font-bold': true })).toBe('px-4 py-2 font-bold');
    });

    it('handles twMerge with responsive and state variants correctly', () => {
        // tailwind-merge understands hover: prefix — both should coexist
        expect(cn('hover:bg-red-500', 'hover:bg-blue-500')).toBe('hover:bg-blue-500');
    });
});
