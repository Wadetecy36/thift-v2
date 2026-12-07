import React from 'react';
import { AlertTriangle, Home, RotateCcw } from 'lucide-react';

interface ErrorBoundaryState {
  hasError: boolean;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  componentDidCatch(): void {
    // Intentionally handled silently in production UI so internal stack traces are not exposed.
  }

  private handleReload = () => {
    window.location.reload();
  };

  private handleGoHome = () => {
    window.location.hash = '/';
    this.setState({ hasError: false });
  };

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    return (
      <div className="min-h-screen bg-brand-cream text-brand-ink flex items-center justify-center px-4 py-12">
        <div
          role="alert"
          className="max-w-md w-full bg-brand-surface border border-brand-border rounded-2xl p-6 sm:p-8 text-center space-y-5 shadow-sm"
        >
          <div className="w-12 h-12 rounded-2xl bg-brand-stone text-brand-orange mx-auto flex items-center justify-center">
            <AlertTriangle className="w-6 h-6" aria-hidden="true" />
          </div>
          <div className="space-y-2">
            <h1 className="font-display font-bold text-xl sm:text-2xl text-brand-ink">
              Something went wrong
            </h1>
            <p className="text-sm text-brand-muted leading-relaxed">
              This page ran into an unexpected problem. Your saved items and cart are stored safely—try returning home or reloading.
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
            <button
              type="button"
              onClick={this.handleGoHome}
              className="min-h-[44px] inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-brand-green text-white text-sm font-semibold cursor-pointer"
            >
              <Home className="w-4 h-4" aria-hidden="true" />
              Back to home
            </button>
            <button
              type="button"
              onClick={this.handleReload}
              className="min-h-[44px] inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-brand-border bg-brand-cream text-brand-ink text-sm font-semibold cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" aria-hidden="true" />
              Reload page
            </button>
          </div>
        </div>
      </div>
    );
  }
}
