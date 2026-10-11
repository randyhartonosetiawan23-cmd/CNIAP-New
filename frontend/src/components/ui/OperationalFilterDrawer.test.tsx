import { fireEvent,render,screen } from '@testing-library/react';
import { describe,expect,it,vi } from 'vitest';
import { OperationalFilterDrawer } from './OperationalFilterDrawer';
describe('Shared operational filter drawer',()=>{
 it('has a persistent close/reset/footer and named modal description',()=>{
  const close=vi.fn(),reset=vi.fn();render(<OperationalFilterDrawer open onOpenChange={close} title="Filter registry" description="Filters apply to loaded rows." count={1} hasFilters onReset={reset}><button type="button">Enabled</button></OperationalFilterDrawer>);
  expect(screen.getByRole('dialog')).toHaveAccessibleName('Filter registry');expect(screen.getByRole('dialog')).toHaveAccessibleDescription('Filters apply to loaded rows.');
  fireEvent.click(screen.getByRole('button',{name:'Reset filters'}));expect(reset).toHaveBeenCalledOnce();fireEvent.click(screen.getByRole('button',{name:'Done'}));expect(close).toHaveBeenCalledWith(false);
 });
 it('disables filter editing during a pending operation without removing close controls',()=>{
  render(<OperationalFilterDrawer open onOpenChange={vi.fn()} title="Filter registry" description="Loaded rows" count={0} hasFilters={false} onReset={vi.fn()} disabled><input aria-label="Field"/></OperationalFilterDrawer>);
  expect(screen.getByRole('textbox',{name:'Field'})).toBeDisabled();expect(screen.getByRole('button',{name:'Reset filters'})).toBeDisabled();expect(screen.getByRole('button',{name:'Close filters'})).toBeEnabled();
 });
});
