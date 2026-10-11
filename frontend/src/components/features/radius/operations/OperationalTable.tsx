import type { CSSProperties } from 'react';
import { DataTable,type DataTableProps } from '@/components/ui/DataTable';
import { sessionTableFooter } from '../sessions/SessionTableFooter';
import { cn } from '@/lib/utils';
export type { Column } from '@/components/ui/DataTable';

export function OperationalTable<T extends{id:string|number}>({scope='records',busy=false,minWidth=0,...props}:DataTableProps<T>&{scope?:string;busy?:boolean;minWidth?:number}){
 const style={'--operational-table-min-width':`${minWidth}px`}as CSSProperties;
 return <div data-ui-contract="operational-table" style={style} className={cn('min-w-0',minWidth>0&&'[&_table]:min-w-[var(--operational-table-min-width)]')}><DataTable<T> density="compact" pageSize={10} minRows={6} borderless footerOutside tableLayout="auto" preservePageOnRefresh stickyActions rowClassName="h-[72px]" {...props} variant="operational"
  footer={props.footer??(!props.hidePagination?(table=>sessionTableFooter(table,{loaded:props.data.length,total:props.totalCount,scope,busy,allowPageJump:true,onPageChange:props.onPageChange})):undefined)} /></div>;
}
