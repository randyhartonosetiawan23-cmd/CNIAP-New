import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';


// Mock the ConditionBuilder component
vi.mock('@/components/policy/ConditionBuilder', () => ({
    ConditionBuilder: () => (
        <div data-testid="condition-builder">Mock Condition Builder</div>
    ),
}));

import { PolicyEditor } from '@/components/policy/PolicyEditor';

describe('PolicyEditor Component', () => {
    it('renders correctly for new policy', () => {
        render(<PolicyEditor />);
        expect(screen.getByText('Create Policy')).toBeInTheDocument();
        expect(screen.getByText('Basic Info')).toBeInTheDocument();
        expect(screen.getByText('Conditions')).toBeInTheDocument();
        expect(screen.getByText('Actions')).toBeInTheDocument();
        expect(screen.getByText('A/B Testing')).toBeInTheDocument();
    });

    it('renders correctly for editing existing policy', () => {
        render(<PolicyEditor policyId={123} />);
        expect(screen.getByText('Edit Policy')).toBeInTheDocument();
    });

    it('shows policy name input in basic info tab', () => {
        render(<PolicyEditor />);
        expect(screen.getByPlaceholderText('e.g., Block VPN Access')).toBeInTheDocument();
    });

    it('shows slug input in basic info tab', () => {
        render(<PolicyEditor />);
        expect(screen.getByPlaceholderText('block-vpn-access')).toBeInTheDocument();
    });

    it('shows description textarea in basic info tab', () => {
        render(<PolicyEditor />);
        expect(screen.getByPlaceholderText('Describe what this policy does...')).toBeInTheDocument();
    });

    it('has Test Policy button', () => {
        render(<PolicyEditor />);
        expect(screen.getByText('Test Policy')).toBeInTheDocument();
    });

    it('has Save Policy button', () => {
        render(<PolicyEditor />);
        expect(screen.getByText('Save Policy')).toBeInTheDocument();
    });

    it('auto-generates slug from name', () => {
        render(<PolicyEditor />);
        const nameInput = screen.getByPlaceholderText('e.g., Block VPN Access');
        fireEvent.change(nameInput, { target: { value: 'My New Policy' } });

        const slugInput = screen.getByPlaceholderText('block-vpn-access') as HTMLInputElement;
        expect(slugInput.value).toBe('my-new-policy');
    });
});
