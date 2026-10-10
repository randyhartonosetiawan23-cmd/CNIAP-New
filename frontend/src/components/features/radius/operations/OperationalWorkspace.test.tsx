import { useState } from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { OperationalTabs } from './OperationalWorkspace';
function Workspace(){const[active,setActive]=useState('one');return <OperationalTabs tabs={[{key:'one',label:'First'},{key:'two',label:'Second'}]} active={active} onChange={setActive}><p>{active} content</p></OperationalTabs>;}
describe('Workspace tab relationships',()=>{
  it('retains every controlled panel node while mounting only the active content',()=>{
    render(<Workspace/>);
    for(const tab of screen.getAllByRole('tab')){const id=tab.getAttribute('aria-controls');expect(id).toBeTruthy();expect(document.getElementById(id!)).not.toBeNull();}
    expect(screen.getByRole('tabpanel')).toHaveTextContent('one content');
    fireEvent.keyDown(screen.getByRole('tab',{name:'First'}),{key:'ArrowRight'});
    expect(screen.getByRole('tab',{name:'Second'})).toHaveFocus();expect(screen.getByRole('tabpanel')).toHaveTextContent('two content');expect(screen.queryByText('one content')).not.toBeInTheDocument();
  });
});
