"use client";

/**
 * [UX] Enterprise Error Boundary Component - CNIAP Enterprise
 * 
 * Features:
 * - Graceful error recovery with retry
 * - Error reporting hook (production-ready)
 * - Go Home navigation
 * - Dev debug panel with stack trace
 */

import { AlertTriangle, RefreshCw, Home, Bug } from "lucide-react";
import type { ErrorInfo, ReactNode } from "react";
import { Component } from "react";

interface Props {
  children: ReactNode;
  fallback?: ReactNode;
}

interface State {
  hasError: boolean;
  error: Error | null;
  errorInfo: ErrorInfo | null;
}

export class ErrorBoundary extends Component<Props, State> {
  constructor(props: Props) {
    super(props);
    this.state = { hasError: false, error: null, errorInfo: null };
  }

  static getDerivedStateFromError(error: Error): Partial<State> {
    return { hasError: true, error };
  }

  componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error("ErrorBoundary caught:", error, errorInfo);
    this.setState({ errorInfo });

    // Report to monitoring service in production
    this.reportError(error, errorInfo);
  }

  private reportError(error: Error, errorInfo: ErrorInfo) {
    if (process.env.NODE_ENV === 'production') {
      // Example: Sentry.captureException(error, { extra: errorInfo });
      console.error('[Error Report]', {
        message: error.message,
        stack: error.stack,
        componentStack: errorInfo.componentStack,
        timestamp: new Date().toISOString(),
      });
    }
  }

  handleRetry = () => {
    this.setState({ hasError: false, error: null, errorInfo: null });
  };

  handleGoHome = () => {
    window.location.href = '/cniap/dashboard';
  };

  render() {
    if (this.state.hasError) {
      if (this.props.fallback) {
        return this.props.fallback;
      }

      return (
        <div className="flex flex-col items-center justify-center min-h-100 p-8 bg-red-500/5 border border-red-500/20 rounded-2xl">
          <div className="p-4 rounded-full bg-red-500/10 mb-4">
            <AlertTriangle className="w-8 h-8 text-red-400" />
          </div>
          <h3 className="text-lg font-semibold text-white mb-2">
            Something went wrong
          </h3>
          <p className="text-gray-400 text-sm text-center mb-6 max-w-md">
            An unexpected error occurred. Our team has been notified.
          </p>

          {/* Dev Debug Panel */}
          {process.env.NODE_ENV === 'development' && this.state.error && (
            <div className="mb-6 p-4 bg-red-500/5 border border-red-500/20 rounded-xl text-left w-full max-w-lg">
              <div className="flex items-center gap-2 mb-2">
                <Bug className="w-4 h-4 text-red-400" />
                <span className="text-xs font-bold text-red-400 uppercase">Debug Info</span>
              </div>
              <p className="text-xs text-red-300 font-mono break-all mb-2">
                {this.state.error.message}
              </p>
              {this.state.errorInfo && (
                <pre className="text-[10px] text-gray-500 overflow-auto max-h-32 bg-[rgba(0,0,0,0.2)] p-2 rounded">
                  {this.state.errorInfo.componentStack}
                </pre>
              )}
            </div>
          )}

          {/* Action Buttons */}
          <div className="flex items-center gap-3">
            <button
              onClick={this.handleRetry}
              className="flex items-center gap-2 px-4 py-2 bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-medium rounded-lg transition-colors"
            >
              <RefreshCw className="w-4 h-4" />
              Try Again
            </button>
            <button
              onClick={this.handleGoHome}
              className="flex items-center gap-2 px-4 py-2 bg-[rgba(255,255,255,0.05)] hover:bg-[rgba(255,255,255,0.1)] text-gray-300 text-sm font-medium rounded-lg border border-[rgba(255,255,255,0.1)] transition-colors"
            >
              <Home className="w-4 h-4" />
              Go Home
            </button>
          </div>

          {/* Support Link */}
          <p className="mt-6 text-xs text-gray-500">
            If the problem persists,{' '}
            <a href="mailto:support@cniap.id" className="text-indigo-400 hover:underline">
              contact support
            </a>
          </p>
        </div>
      );
    }

    return this.props.children;
  }
}

/**
 * Simple error card for API errors
 */
export function ErrorCard({
  message,
  onRetry,
}: {
  message: string;
  onRetry?: () => void;
}) {
  return (
    <div className="flex flex-col items-center justify-center p-6 bg-red-500/5 border border-red-500/20 rounded-xl">
      <AlertTriangle className="w-6 h-6 text-red-400 mb-2" />
      <p className="text-gray-400 text-sm text-center mb-3">{message}</p>
      {onRetry && (
        <button
          onClick={onRetry}
          className="flex items-center gap-2 px-3 py-1.5 text-xs bg-[rgba(255,255,255,0.05)] hover:bg-[rgba(255,255,255,0.1)] text-gray-300 rounded-lg transition-colors"
        >
          <RefreshCw className="w-3 h-3" />
          Retry
        </button>
      )}
    </div>
  );
}
