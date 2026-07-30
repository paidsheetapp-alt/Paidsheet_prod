import { Component, type ReactNode } from "react";

type Props = { children: ReactNode };
type State = { hasError: boolean };

/**
 * App-wide error boundary. Without it, an uncaught render error unmounts the
 * whole React tree and the user is left staring at a blank WebView. This catches
 * it and shows a recoverable fallback instead.
 */
export class ErrorBoundary extends Component<Props, State> {
  state: State = { hasError: false };

  static getDerivedStateFromError(): State {
    return { hasError: true };
  }

  componentDidCatch(error: unknown, info: unknown) {
    // Surfaces in logcat / remote logging; wire a crash reporter here later.
    console.error("Uncaught UI error:", error, info);
  }

  handleReload = () => {
    // Full reload clears the broken component state.
    window.location.assign("/");
  };

  render() {
    if (!this.state.hasError) return this.props.children;
    return (
      <div className="flex min-h-dvh flex-col items-center justify-center gap-4 px-8 text-center">
        <p className="font-display text-2xl font-bold">Something went wrong</p>
        <p className="max-w-xs text-sm text-muted-foreground">
          The app hit an unexpected error. Reloading usually fixes it.
        </p>
        <button
          onClick={this.handleReload}
          className="h-11 rounded-xl bg-gradient-gold px-6 font-medium text-primary-foreground shadow-gold"
        >
          Reload
        </button>
      </div>
    );
  }
}
