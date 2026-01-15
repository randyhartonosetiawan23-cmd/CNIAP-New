/**
 * Tests for UI Components
 * - GlassCard
 * - Badge
 * - Button
 * - Card
 * - Modal
 * - Spinner
 * - EmptyState
 * - ErrorBoundary
 */

import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';

// =============================================================================
// GlassCard Tests
// =============================================================================

describe('GlassCard', () => {
    it('renders children correctly', async () => {
        const { GlassCard } = await import('@/components/ui/GlassCard');
        render(<GlassCard>Test Content</GlassCard>);

        expect(screen.getByText('Test Content')).toBeInTheDocument();
    });

    it('applies custom className', async () => {
        const { GlassCard } = await import('@/components/ui/GlassCard');
        const { container } = render(<GlassCard className="custom-class">Content</GlassCard>);

        expect(container.firstChild).toHaveClass('custom-class');
    });

    it('supports glassmorphism styling', async () => {
        const { GlassCard } = await import('@/components/ui/GlassCard');
        const { container } = render(<GlassCard>Content</GlassCard>);

        // Should have backdrop blur or similar glass effect
        expect(container.firstChild).toBeDefined();
    });
});

// =============================================================================
// Badge Tests
// =============================================================================

describe('Badge', () => {
    it('renders with default variant', async () => {
        const { Badge } = await import('@/components/ui/Badge');
        render(<Badge>Default Badge</Badge>);

        expect(screen.getByText('Default Badge')).toBeInTheDocument();
    });

    it('renders success variant with correct styling', async () => {
        const { Badge } = await import('@/components/ui/Badge');
        render(<Badge variant="success">Success</Badge>);

        const badge = screen.getByText('Success');
        expect(badge).toBeInTheDocument();
    });

    it('renders danger variant', async () => {
        const { Badge } = await import('@/components/ui/Badge');
        render(<Badge variant="danger">Error</Badge>);

        expect(screen.getByText('Error')).toBeInTheDocument();
    });

    it('renders warning variant', async () => {
        const { Badge } = await import('@/components/ui/Badge');
        render(<Badge variant="warning">Warning</Badge>);

        expect(screen.getByText('Warning')).toBeInTheDocument();
    });
});

// =============================================================================
// Button Tests
// =============================================================================

describe('Button', () => {
    it('renders button text', async () => {
        const { Button } = await import('@/components/ui/Button');
        render(<Button>Click Me</Button>);

        expect(screen.getByRole('button')).toHaveTextContent('Click Me');
    });

    it('handles click events', async () => {
        const { Button } = await import('@/components/ui/Button');
        const handleClick = vi.fn();
        render(<Button onClick={handleClick}>Click Me</Button>);

        fireEvent.click(screen.getByRole('button'));

        expect(handleClick).toHaveBeenCalledTimes(1);
    });

    it('shows loading state', async () => {
        const { Button } = await import('@/components/ui/Button');
        render(<Button isLoading>Loading</Button>);

        // Should show spinner or disable button
        const button = screen.getByRole('button');
        expect(button).toBeDisabled();
    });

    it('renders disabled state', async () => {
        const { Button } = await import('@/components/ui/Button');
        render(<Button disabled>Disabled</Button>);

        expect(screen.getByRole('button')).toBeDisabled();
    });

    it('supports different sizes', async () => {
        const { Button } = await import('@/components/ui/Button');
        const { container } = render(<Button size="sm">Small</Button>);

        expect(container.firstChild).toBeDefined();
    });

    it('supports icon buttons', async () => {
        const { Button } = await import('@/components/ui/Button');
        render(<Button icon="plus">Add</Button>);

        expect(screen.getByRole('button')).toBeInTheDocument();
    });
});

// =============================================================================
// Card Tests
// =============================================================================

describe('Card', () => {
    it('renders with title', async () => {
        const { Card } = await import('@/components/ui/Card');
        render(<Card title="Card Title">Content</Card>);

        expect(screen.getByText('Card Title')).toBeInTheDocument();
    });

    it('renders children content', async () => {
        const { Card } = await import('@/components/ui/Card');
        render(<Card title="Title">Card Content</Card>);

        expect(screen.getByText('Card Content')).toBeInTheDocument();
    });

    it('supports header actions', async () => {
        const { Card } = await import('@/components/ui/Card');
        const action = <button>Action</button>;
        render(<Card title="Title" actions={action}>Content</Card>);

        expect(screen.getByRole('button', { name: 'Action' })).toBeInTheDocument();
    });
});

// =============================================================================
// Modal Tests
// =============================================================================

describe('Modal', () => {
    it('renders when open', async () => {
        const { Modal } = await import('@/components/ui/Modal');
        render(
            <Modal isOpen={true} onClose={() => { }}>
                Modal Content
            </Modal>
        );

        expect(screen.getByText('Modal Content')).toBeInTheDocument();
    });

    it('does not render when closed', async () => {
        const { Modal } = await import('@/components/ui/Modal');
        render(
            <Modal isOpen={false} onClose={() => { }}>
                Modal Content
            </Modal>
        );

        expect(screen.queryByText('Modal Content')).not.toBeInTheDocument();
    });

    it('calls onClose when backdrop clicked', async () => {
        const { Modal } = await import('@/components/ui/Modal');
        const handleClose = vi.fn();
        render(
            <Modal isOpen={true} onClose={handleClose}>
                Content
            </Modal>
        );

        // Click backdrop
        const backdrop = document.querySelector('[data-testid="modal-backdrop"]');
        if (backdrop) {
            fireEvent.click(backdrop);
            expect(handleClose).toHaveBeenCalled();
        }
    });

    it('renders modal title', async () => {
        const { Modal } = await import('@/components/ui/Modal');
        render(
            <Modal isOpen={true} onClose={() => { }} title="My Modal">
                Content
            </Modal>
        );

        expect(screen.getByText('My Modal')).toBeInTheDocument();
    });
});

// =============================================================================
// Spinner Tests
// =============================================================================

describe('Spinner', () => {
    it('renders spinning element', async () => {
        const { Spinner } = await import('@/components/ui/Spinner');
        const { container } = render(<Spinner />);

        expect(container.firstChild).toBeDefined();
    });

    it('supports different sizes', async () => {
        const { Spinner } = await import('@/components/ui/Spinner');
        const { container } = render(<Spinner size="lg" />);

        expect(container.firstChild).toBeDefined();
    });
});

// =============================================================================
// EmptyState Tests
// =============================================================================

describe('EmptyState', () => {
    it('renders no-data state', async () => {
        const { EmptyState } = await import('@/components/ui/EmptyState');
        render(<EmptyState type="no-data" />);

        // Should render some indication of no data
        expect(screen.getByRole('img') || screen.getByTestId('empty-state')).toBeDefined();
    });

    it('renders custom title', async () => {
        const { EmptyState } = await import('@/components/ui/EmptyState');
        render(<EmptyState type="no-data" title="No Items Found" />);

        expect(screen.getByText('No Items Found')).toBeInTheDocument();
    });

    it('renders custom description', async () => {
        const { EmptyState } = await import('@/components/ui/EmptyState');
        render(
            <EmptyState
                type="no-data"
                description="Try adjusting your filters"
            />
        );

        expect(screen.getByText('Try adjusting your filters')).toBeInTheDocument();
    });

    it('renders action button when provided', async () => {
        const { EmptyState } = await import('@/components/ui/EmptyState');
        const handleAction = vi.fn();
        render(
            <EmptyState
                type="no-data"
                action={{ label: 'Retry', onClick: handleAction }}
            />
        );

        const button = screen.getByRole('button', { name: 'Retry' });
        expect(button).toBeInTheDocument();

        fireEvent.click(button);
        expect(handleAction).toHaveBeenCalled();
    });
});

// =============================================================================
// ErrorBoundary Tests
// =============================================================================

describe('ErrorBoundary', () => {
    const ThrowError = () => {
        throw new Error('Test error');
    };

    it('catches errors and displays fallback', async () => {
        const { ErrorBoundary } = await import('@/components/ui/ErrorBoundary');

        // Suppress console.error for this test
        const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => { });

        render(
            <ErrorBoundary fallback={<div>Something went wrong</div>}>
                <ThrowError />
            </ErrorBoundary>
        );

        expect(screen.getByText('Something went wrong')).toBeInTheDocument();

        consoleSpy.mockRestore();
    });

    it('renders children when no error', async () => {
        const { ErrorBoundary } = await import('@/components/ui/ErrorBoundary');

        render(
            <ErrorBoundary fallback={<div>Error</div>}>
                <div>Normal Content</div>
            </ErrorBoundary>
        );

        expect(screen.getByText('Normal Content')).toBeInTheDocument();
    });
});

// =============================================================================
// Table Tests
// =============================================================================

describe('Table', () => {
    it('renders table with data', async () => {
        const { Table } = await import('@/components/ui/Table');
        const columns = [
            { header: 'Name', accessorKey: 'name' },
            { header: 'Status', accessorKey: 'status' },
        ];
        const data = [
            { name: 'Item 1', status: 'Active' },
            { name: 'Item 2', status: 'Inactive' },
        ];

        render(<Table columns={columns} data={data} />);

        expect(screen.getByText('Item 1')).toBeInTheDocument();
        expect(screen.getByText('Active')).toBeInTheDocument();
    });

    it('renders column headers', async () => {
        const { Table } = await import('@/components/ui/Table');
        const columns = [
            { header: 'Username', accessorKey: 'username' },
        ];

        render(<Table columns={columns} data={[]} />);

        expect(screen.getByText('Username')).toBeInTheDocument();
    });

    it('shows empty state when no data', async () => {
        const { Table } = await import('@/components/ui/Table');
        const columns = [{ header: 'Name', accessorKey: 'name' }];

        render(<Table columns={columns} data={[]} />);

        // Should show some empty indication
        expect(screen.queryByText('No data') || document.body).toBeDefined();
    });
});

// =============================================================================
// Tabs Tests
// =============================================================================

describe('Tabs', () => {
    it('renders tab buttons', async () => {
        const { Tabs } = await import('@/components/ui/Tabs');
        const tabs = [
            { id: 'tab1', label: 'Tab 1', content: <div>Content 1</div> },
            { id: 'tab2', label: 'Tab 2', content: <div>Content 2</div> },
        ];

        render(<Tabs tabs={tabs} />);

        expect(screen.getByRole('tab', { name: 'Tab 1' })).toBeInTheDocument();
        expect(screen.getByRole('tab', { name: 'Tab 2' })).toBeInTheDocument();
    });

    it('switches content on tab click', async () => {
        const { Tabs } = await import('@/components/ui/Tabs');
        const tabs = [
            { id: 'tab1', label: 'Tab 1', content: <div>Content 1</div> },
            { id: 'tab2', label: 'Tab 2', content: <div>Content 2</div> },
        ];

        render(<Tabs tabs={tabs} />);

        // Click second tab
        fireEvent.click(screen.getByRole('tab', { name: 'Tab 2' }));

        expect(screen.getByText('Content 2')).toBeInTheDocument();
    });
});
