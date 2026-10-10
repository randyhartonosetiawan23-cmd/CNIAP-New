import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
const state=vi.hoisted(()=>({dark:false,option:undefined as Record<string,unknown>|undefined}));
vi.mock('@/context/ThemeContext',()=>({useTheme:()=>({isDark:state.dark})}));
vi.mock('echarts-for-react',()=>({default:({option}:{option:Record<string,unknown>})=>{state.option=option;return <div data-testid="chart" />;}}));
import { OperationalLineChart } from './OperationalLineChart';
describe('Operational chart accuracy and theme',()=>{
  it('renders light-theme colors and keeps missing samples as gaps without smoothing',()=>{
    const {container}=render(<OperationalLineChart labels={['one','two']} series={[{name:'RX',values:[0,null]}]} format={String} />);
    expect(screen.getByTestId('chart')).toBeInTheDocument();expect(container.querySelector('[data-chart-theme="dawn"]')).not.toBeNull();
    expect(state.option?.backgroundColor).toBe('transparent');expect(state.option?.animation).toBe(false);
    expect(state.option?.series).toEqual([expect.objectContaining({data:[0,null],smooth:false,connectNulls:false})]);
  });
});
