// [DATE: 2026-09-18] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Add the shared tooltip surface contract.
// REASON  : Tooltips still used blur and heavy elevation unlike the flat NAS interaction baseline.
// IMPACT  : Tooltip presentation only; trigger, timing, and accessible tooltip semantics remain unchanged.
// REF     : UI-CONSISTENCY-AUDIT-2026-09-18

import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from './Tooltip';

describe('Tooltip visual contract', () => {
  it('uses the flat enterprise surface without blur or heavy elevation', () => {
    render(
      <TooltipProvider>
        <Tooltip defaultOpen>
          <TooltipTrigger asChild>
            <button type="button">Help</button>
          </TooltipTrigger>
          <TooltipContent>Network context</TooltipContent>
        </Tooltip>
      </TooltipProvider>,
    );

    const content = document.querySelector('[data-radix-popper-content-wrapper] > div');
    if (!content) throw new Error('Tooltip content did not render');

    expect(content).toHaveClass('rounded-none', 'border-border', 'bg-surface-1', 'text-foreground');
    expect(content).not.toHaveClass('backdrop-blur-md', 'shadow-2xl');
  });
});
