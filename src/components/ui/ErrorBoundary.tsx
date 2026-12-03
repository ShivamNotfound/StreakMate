import { Component, type ErrorInfo, type ReactNode } from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  errorMessage: string | null;
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = {
    hasError: false,
    errorMessage: null,
  };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      errorMessage: error.message || 'An unexpected application error occurred.',
    };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    if (import.meta.env.DEV) {
      console.error('ErrorBoundary caught error:', error, info.componentStack);
    }
  }

  private handleReload = () => {
    window.location.reload();
  };

  private handleReset = () => {
    this.setState({ hasError: false, errorMessage: null });
  };

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    return (
      <main className="flex min-h-dvh items-center justify-center bg-canvas px-4 py-8 text-ink">
        <div className="w-full max-w-md rounded-[var(--radius-card)] border border-danger-border bg-surface-elevated p-6 shadow-[var(--shadow-elevated)]">
          <div className="flex items-center gap-3 text-danger-ink">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-danger-border bg-danger-soft">
              <AlertTriangle className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <h1 className="text-base font-semibold text-ink">Something went wrong</h1>
              <p className="text-xs text-ink-secondary">
                Your timer state in browser storage is safe.
              </p>
            </div>
          </div>

          {this.state.errorMessage ? (
            <p className="mt-4 rounded-xl border border-border-subtle bg-surface-subtle px-3 py-2 text-xs text-ink-secondary">
              {this.state.errorMessage}
            </p>
          ) : null}

          <div className="mt-5 flex flex-wrap gap-2.5">
            <button
              type="button"
              onClick={this.handleReload}
              className="ui-btn-primary text-sm"
            >
              <RotateCcw className="h-4 w-4" aria-hidden="true" />
              Reload App
            </button>
            <button
              type="button"
              onClick={this.handleReset}
              className="ui-btn-secondary text-sm"
            >
              Try Again
            </button>
          </div>
        </div>
      </main>
    );
  }
}
