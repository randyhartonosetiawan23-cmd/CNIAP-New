// [DATE: 2026-09-17] [randyhartonosetiawan23@mhs.politala.ac.id]
// CHANGE  : Route icon imports through the application icon registry.
// REASON  : Centralize Tabler icon usage behind the application icon registry.
// IMPACT  : Frontend icon source boundary only; component behavior remains unchanged.
// REF     : UI-ICON-SYSTEM-2026-09-17

"use client";

import type { ErrorInfo, ReactNode } from "react";
import React, { Component } from "react";
import { AlertCircle, RefreshCw } from "@/lib/icons";
import { cn } from "@/lib/utils";

interface Props {
 children: ReactNode;
 widgetTitle?: string;
 className?: string;
}

interface State {
 hasError: boolean;
 error: Error | null;
}

export class WidgetErrorBoundary extends Component<Props, State> {
 public state: State = {
 hasError: false,
 error: null,
 };

 public static getDerivedStateFromError(error: Error): State {
 return { hasError: true, error };
 }

 public componentDidCatch(error: Error, errorInfo: ErrorInfo) {
 console.error("Uncaught error in widget:", error, errorInfo);
 }

 private handleRetry = () => {
 this.setState({ hasError: false, error: null });
 };

 public render() {
 if (this.state.hasError) {
 return (
 <div className={cn(
 "relative flex flex-col h-full rounded-xl border border-red-500/30 bg-red-500/5 p-4 items-center justify-center text-center",
 this.props.className
 )}>
 <AlertCircle className="w-8 h-8 text-red-500 mb-3" />
 <h3 className="text-sm font-semibold text-foreground">Widget Error</h3>
 <p className="text-xs text-muted-foreground mb-4 max-w-50">
 {this.props.widgetTitle || "Component"} failed to render.
 </p>
 <button
 onClick={this.handleRetry}
 className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-background border border-border rounded-full hover:bg-accent transition-colors"
 >
 <RefreshCw className="w-3 h-3" />
 Try Again
 </button>
 </div>
 );
 }

 return this.props.children;
 }
}
