import { Component, type ReactNode } from 'react';

const RELOAD_SECONDS = 10;

/** Kiosks and wall screens run for months with nobody to reload them, so they reload themselves. */
export class ErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  override state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  override componentDidCatch() {
    setTimeout(() => location.reload(), RELOAD_SECONDS * 1_000);
  }

  override render() {
    if (!this.state.failed) return this.props.children;
    return (
      <main className="grid min-h-dvh place-content-center gap-3 p-6">
        <h1 className="text-4xl font-extrabold">This screen stopped working</h1>
        <p className="text-lg">It starts again by itself in {RELOAD_SECONDS} seconds.</p>
      </main>
    );
  }
}
