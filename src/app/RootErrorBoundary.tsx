// ─── RootErrorBoundary — Friendly error catcher ─────────────────────────────

import { Component, type ErrorInfo, type ReactNode } from 'react';
import { Button } from '../components/ui/Button';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  error: Error | null;
}

export class RootErrorBoundary extends Component<Props, State> {
  public state: State = {
    hasError: false,
    error: null,
  };

  public static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error };
  }

  public componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error('[FocusedBar] Uncaught error:', error, errorInfo);
  }

  private handleReload = () => {
    window.location.reload();
  };

  public render() {
    if (this.state.hasError) {
      return (
        <div
          className="min-h-screen flex items-center justify-center p-6"
          style={{ backgroundColor: 'var(--color-room-bg)' }}
        >
          <div
            className="w-full max-w-md rounded-2xl p-8 text-center shadow-lg"
            style={{ backgroundColor: 'var(--color-panel-surface)' }}
          >
            <div
              className="w-16 h-16 rounded-full flex items-center justify-center mx-auto mb-4"
              style={{ backgroundColor: 'var(--color-quiet-surface)' }}
            >
              <span className="text-2xl">🌱</span>
            </div>
            <h1
              className="text-xl font-bold mb-2"
              style={{
                fontFamily: 'var(--font-heading)',
                color: 'var(--color-strong-text)',
              }}
            >
              Something took a detour
            </h1>
            <p
              className="text-sm mb-6"
              style={{ color: 'var(--color-muted-text)' }}
            >
              Your session data and tasks are safely stored locally. A quick reload should set things right.
            </p>
            <Button variant="primary" size="md" onClick={this.handleReload}>
              Reload Room
            </Button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
