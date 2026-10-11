import { fireEvent,render,screen } from '@testing-library/react';
import { describe,expect,it } from 'vitest';
import { OperationalTable } from './OperationalTable';
import { DataTable } from '@/components/ui/DataTable';
const columns=[{header:'Account',accessorKey:'name' as const},{header:'Sessions',accessorKey:'count' as const,align:'center' as const}];
describe('Operational table presentation and pagination',()=>{
 it('uses integer-appropriate formatting while keeping legacy table numeric behavior',()=>{
  const{unmount}=render(<OperationalTable data={[{id:1,name:'Campus',count:12}]} columns={columns}/>);expect(screen.getByText('12',{exact:true})).toBeInTheDocument();expect(screen.queryByText('12.00')).not.toBeInTheDocument();unmount();
  render(<DataTable data={[{id:1,name:'Campus',count:12}]} columns={columns}/>);expect(screen.getByText('12.00')).toBeInTheDocument();
 });
 it('uses one shared footer for row-size changes, page jump and next/previous',()=>{
  const{container}=render(<OperationalTable data={Array.from({length:31},(_,index)=>({id:index,name:`Account ${index+1}`,count:index}))} columns={columns}/>);
  expect(container.querySelector('[data-ui-contract="session-table-footer"]')).toHaveTextContent('31 loaded records · Page 1 of 4');fireEvent.click(screen.getByRole('button',{name:'Next page'}));expect(screen.getByText('Account 11')).toBeInTheDocument();
  fireEvent.change(screen.getByRole('spinbutton',{name:'Go to page'}),{target:{value:'3'}});fireEvent.keyDown(screen.getByRole('spinbutton',{name:'Go to page'}),{key:'Enter'});expect(screen.getByText('Account 21')).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button',{name:'20 rows per page'}));expect(container.querySelector('[data-ui-contract="session-table-footer"]')).toHaveTextContent('Page 2 of 2');
 });
 it('matches skeleton count to the operational body and uses a single centered empty state',()=>{
  const{container,rerender}=render(<OperationalTable data={[]} columns={columns} loading/>);expect(container.querySelectorAll('[data-table-placeholder="loading"]')).toHaveLength(6);
  rerender(<OperationalTable data={[]} columns={columns} emptyTitle="No scoped rows"/>);expect(screen.getByText('No scoped rows')).toBeInTheDocument();expect(container.querySelectorAll('[data-table-placeholder="empty"]')).toHaveLength(1);expect(container.querySelectorAll('[data-table-placeholder="filler"]')).toHaveLength(0);
 });
});
