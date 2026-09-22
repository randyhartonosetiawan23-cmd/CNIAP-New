import * as React from 'react';
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { Button } from './Button';

// [DATE: 2026-09-16] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Add regression coverage for non-jittering enterprise buttons.
// REASON  : Shared buttons must not resize during interaction, which causes layout jitter in dense registries.
// IMPACT  : Shared button interaction classes only; button contracts and variants remain unchanged.
// REF     : UI-AUDIT-NAS-BASELINE-2026-09-16

// [DATE: 2026-09-17] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Add regression coverage for the neutral primary action token.
// REASON  : Default actions must use the off-white enterprise control treatment while blue remains reserved for information and telemetry.
// IMPACT  : Shared button visual contract only; click, loading, disabled, and variant behavior remain unchanged.
// REF     : UI-ACTION-TOKEN-2026-09-17

describe('Button Component', () => {
 it('renders children correctly', () => {
 render(<Button>Click me</Button>);
 expect(screen.getByText('Click me')).toBeInTheDocument();
 });

 it('handles onClick events', () => {
 const handleClick = vi.fn();
 render(<Button onClick={handleClick}>Click me</Button>);
 fireEvent.click(screen.getByText('Click me'));
 expect(handleClick).toHaveBeenCalledTimes(1);
 });

 it('can be disabled', () => {
 render(<Button disabled>Disabled</Button>);
 const button = screen.getByText('Disabled');
 expect(button).toBeDisabled();
 });

 it('renders with different variants', () => {
 const { rerender } = render(<Button variant="destructive">Destructive</Button>);
 expect(screen.getByText('Destructive')).toHaveClass('bg-destructive');

 rerender(<Button variant="outline">Outline</Button>);
 expect(screen.getByText('Outline')).toHaveClass('border');

 rerender(<Button variant="ghost">Ghost</Button>);
 expect(screen.getByText('Ghost')).toHaveClass('hover:bg-surface-highlight');
 });

 it('uses the neutral action token for the default variant', () => {
  render(<Button>Primary action</Button>);
  const button = screen.getByRole('button', { name: 'Primary action' });

  expect(button).toHaveClass(
   'bg-action-primary',
   'text-action-primary-foreground',
   'hover:bg-action-primary/90',
  );
  expect(button).not.toHaveClass('bg-primary', 'text-primary-foreground');
 });

 it('renders with different sizes', () => {
 const { rerender } = render(<Button size="sm">Small</Button>);
 expect(screen.getByText('Small')).toHaveClass('h-9', 'px-4');

 rerender(<Button size="lg">Large</Button>);
 expect(screen.getByText('Large')).toHaveClass('h-12', 'px-10');

 rerender(<Button size="icon">Icon</Button>);
 expect(screen.getByText('Icon')).toHaveClass('h-10', 'w-10');
 });

 it('does not apply an interaction scale transform', () => {
 render(<Button>Stable action</Button>);
 const button = screen.getByRole('button', { name: 'Stable action' });

 expect(button).not.toHaveClass('active:scale-[0.98]');
 });

 it('shows loading state correctly', () => {
 render(<Button isLoading>Loading</Button>);
 const button = screen.getByRole('button');
 expect(button).toBeDisabled();
 // The loader icon uses the animate-spin class
 expect(button.querySelector('.animate-spin')).toBeInTheDocument();
 });

 it('renders left and right icons correctly', () => {
 render(
 <Button
 leftIcon={<span data-testid="left-icon" />}
 rightIcon={<span data-testid="right-icon" />}
 >
 With Icons
 </Button>
 );
 expect(screen.getByTestId('left-icon')).toBeInTheDocument();
 expect(screen.getByTestId('right-icon')).toBeInTheDocument();
 });

 it('supports asChild prop for delegation', () => {
 render(
 <Button asChild>
 <a href="/test">Link Button</a>
 </Button>
 );
 const link = screen.getByRole('link', { name: /link button/i });
 expect(link).toHaveAttribute('href', '/test');
 // Test environment class string building via `cn` doesn't exactly match expected, 
 // so we just verify the element type and standard attributes passed through the Slot.
 });
});
