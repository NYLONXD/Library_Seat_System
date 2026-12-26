import { useEffect } from 'react';

/**
 * Lets this page open without a connection after the first visit. Browsers allow that only
 * over HTTPS or on localhost, and it stays off during development.
 */
export function useOfflineStart(): void {
  useEffect(() => {
    if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return;
    void (async () => {
      await navigator.serviceWorker.register('/sw.js');
      const { active } = await navigator.serviceWorker.ready;
      // On a first visit these files were loaded before the worker could keep a copy.
      active?.postMessage({ keep: performance.getEntriesByType('resource').map((entry) => entry.name) });
    })().catch(() => {}); // the page works without it
  }, []);
}
