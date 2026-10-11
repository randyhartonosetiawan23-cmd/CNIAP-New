import type { ReactNode } from 'react';
import { useId,useRef } from 'react';
import { Dialog,DialogContent,DialogDescription,DialogTitle } from './Dialog';
import { Button } from './Button';
import { Close,Filter } from '@/lib/icons/carbon';

export function OperationalFilterDrawer({open,onOpenChange,title,description,count,hasFilters,onReset,children,onRestoreFocus,disabled=false}:{open:boolean;onOpenChange:(value:boolean)=>void;title:string;description:string;count:number;hasFilters:boolean;onReset:()=>void;children:ReactNode;onRestoreFocus?:()=>void;disabled?:boolean}){
 const descriptionId=useId();
 const previousFocus=useRef<HTMLElement|null>(null);
 return <Dialog open={open} onOpenChange={onOpenChange}><DialogContent aria-describedby={descriptionId} overlayClassName="z-[80] bg-black/50" onOpenAutoFocus={()=>{previousFocus.current=document.activeElement as HTMLElement|null;}} onCloseAutoFocus={event=>{event.preventDefault();if(onRestoreFocus)onRestoreFocus();else previousFocus.current?.focus();}}
  data-ui-contract="operational-filter-drawer" className="session-workspace fixed inset-y-0 left-auto right-0 z-[81] flex h-[100dvh] max-h-[100dvh] w-[min(100vw,320px)] max-w-none translate-x-0 translate-y-0 flex-col overflow-hidden rounded-none border-l border-border bg-surface-0 p-0 shadow-panel-soft sm:top-[80px] sm:h-[calc(100dvh-80px)] sm:max-h-[calc(100dvh-80px)] [&>button]:hidden">
  <div className="flex shrink-0 items-start justify-between gap-3 border-b border-border bg-surface-1 px-5 py-4"><div className="min-w-0"><div className="flex items-center gap-2"><Filter size={15} className="shrink-0 text-muted-foreground"/><DialogTitle className="text-[12px] font-semibold tracking-tight text-foreground">{title}</DialogTitle></div><div id={descriptionId}><DialogDescription className="mt-1 text-[11px] leading-relaxed text-muted-foreground">{description}</DialogDescription></div></div><Button type="button" variant="ghost" size="icon" aria-label="Close filters" onClick={()=>onOpenChange(false)} className="h-9 w-9 shrink-0 text-muted-foreground"><Close size={16}/></Button></div>
  <div className="flex shrink-0 items-center justify-between gap-3 border-b border-border px-5 py-3 text-[11px] text-muted-foreground"><span>{count?`${count} filter group${count===1?'':'s'} active`:'No advanced filters active'}</span>{hasFilters&&<Button type="button" variant="ghost" size="sm" disabled={disabled} onClick={onReset} className="h-8 px-2 text-[11px]">Clear all</Button>}</div>
  <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4"><fieldset disabled={disabled} className="min-w-0 space-y-5 [&_select]:h-9 [&_select]:rounded-none [&_select]:border-border [&_select]:bg-surface-1 [&_select]:text-[11px] [&_button]:min-h-9 [&_[aria-pressed=true]]:border-border-strong [&_[aria-pressed=true]]:bg-surface-highlight [&_[aria-pressed=true]]:text-foreground">{children}</fieldset></div>
  <div className="flex shrink-0 items-center justify-between gap-3 border-t border-border bg-surface-1 px-5 py-3"><Button type="button" variant="outline" size="sm" disabled={disabled||!hasFilters} onClick={onReset} className="h-9 px-3 text-[11px]">Reset filters</Button><Button type="button" size="sm" onClick={()=>onOpenChange(false)} className="h-9 px-4 text-[11px]">Done</Button></div>
 </DialogContent></Dialog>;
}
