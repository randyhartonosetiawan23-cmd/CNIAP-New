// [DATE: 2026-09-17] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Assert the shared Input enterprise control-height contract.
// REASON  : Keep form controls aligned with the h-9 enterprise density standard.
// IMPACT  : Frontend component contract coverage only.
// REF     : UI-CONSISTENCY-AUDIT-2026-09-17

import * as React from 'react';
import { describe, it, expect } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { Input } from './Input';

describe('Input Component', () => {
 it('renders correctly', () => {
 render(<Input placeholder="Enter username" />);
 const inputElement = screen.getByPlaceholderText('Enter username');
 expect(inputElement).toBeInTheDocument();
 expect(inputElement.tagName).toBe('INPUT');
 });

 it('passes standard HTML attributes', () => {
 render(<Input id="test-input" name="username" type="password" />);
 const inputElement = screen.getByDisplayValue('');
 expect(inputElement).toHaveAttribute('id', 'test-input');
 expect(inputElement).toHaveAttribute('name', 'username');
 expect(inputElement).toHaveAttribute('type', 'password');
 });

 it('merges custom className passed as prop', () => {
 render(<Input data-testid="custom-input" className="custom-class-123" />);
 const inputElement = screen.getByTestId('custom-input');
 expect(inputElement).toHaveClass('custom-class-123');
 expect(inputElement).toHaveClass('flex', 'h-9', 'w-full', 'rounded-none', 'border');
 });

 it('handles onChange events', () => {
 let value = '';
 const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
 value = e.target.value;
 };

 render(<Input data-testid="change-input" onChange={handleChange} />);
 const inputElement = screen.getByTestId('change-input');

 fireEvent.change(inputElement, { target: { value: 'cniap-admin' } });
 expect(value).toBe('cniap-admin');
 });

 it('respects disabled state', () => {
 render(<Input data-testid="disabled-input" disabled />);
 const inputElement = screen.getByTestId('disabled-input');
 expect(inputElement).toBeDisabled();
 expect(inputElement).toHaveClass('disabled:cursor-not-allowed', 'disabled:opacity-50');
 });
});
