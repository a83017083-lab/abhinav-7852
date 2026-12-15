import React from 'react';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error?.message || 'An unexpected error occurred.',
    };
  }

  componentDidCatch(error: Error) {
    console.error('Application ErrorBoundary caught:', error);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex min-h-screen items-center justify-center bg-[var(--bg)] px-6 text-[var(--ink)]">
          <div className="w-full max-w-md rounded-[24px] border border-[var(--border-strong)] bg-[var(--surface)] p-8 text-center">
            <p className="font-mono text-[10.5px] tracking-[0.18em] text-[var(--accent)] uppercase">
              Something went wrong
            </p>
            <h1 className="font-serif-editorial mt-3 text-4xl text-[var(--ink)]">
              Let&apos;s refresh the page.
            </h1>
            <p className="mt-3 text-sm text-[var(--muted)]">
              A temporary application error interrupted the view. Reload to continue browsing.
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="btn-pill-solid mt-6 inline-flex h-11 items-center justify-center px-6 text-xs font-medium"
            >
              Reload Portfolio
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
