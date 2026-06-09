import * as React from 'react';
import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { Table, TableHeader, TableBody, TableFooter, TableHead, TableRow, TableCell, TableCaption } from './Table';

describe('Table Components', () => {
    it('renders a complete table structure correctly', () => {
        render(
            <Table data-testid="test-table">
                <TableCaption>A test table</TableCaption>
                <TableHeader>
                    <TableRow data-testid="header-row">
                        <TableHead>Head 1</TableHead>
                        <TableHead>Head 2</TableHead>
                    </TableRow>
                </TableHeader>
                <TableBody>
                    <TableRow data-testid="body-row">
                        <TableCell>Cell 1</TableCell>
                        <TableCell>Cell 2</TableCell>
                    </TableRow>
                </TableBody>
                <TableFooter>
                    <TableRow data-testid="footer-row">
                        <TableCell colSpan={2}>Footer Content</TableCell>
                    </TableRow>
                </TableFooter>
            </Table>
        );

        // Check overall table wrapper and table itself
        const tableElement = screen.getByTestId('test-table');
        expect(tableElement).toBeInTheDocument();
        expect(tableElement.tagName).toBe('TABLE');

        // Ensure caption is rendered
        expect(screen.getByText('A test table')).toBeInTheDocument();

        // Ensure header row is rendered
        const headerRow = screen.getByTestId('header-row');
        expect(headerRow.tagName).toBe('TR');
        expect(screen.getByText('Head 1')).toBeInTheDocument();

        // Ensure body cell renders
        const bodyRow = screen.getByTestId('body-row');
        expect(bodyRow.tagName).toBe('TR');
        expect(screen.getByText('Cell 1')).toBeInTheDocument();

        // Ensure footer builds correctly
        const footerRow = screen.getByTestId('footer-row');
        expect(footerRow.tagName).toBe('TR');
        expect(screen.getByText('Footer Content')).toBeInTheDocument();
    });
});
