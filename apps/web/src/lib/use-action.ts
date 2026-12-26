import { useCallback, useState } from 'react';

/** Runs something the user asked for, and keeps track of whether it is running or has failed. */
export function useAction<A extends unknown[]>(action: (...args: A) => Promise<void>) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();

  const run = useCallback(
    async (...args: A) => {
      setBusy(true);
      setError(undefined);
      try {
        await action(...args);
      } catch (problem) {
        setError((problem as Error).message);
      } finally {
        setBusy(false);
      }
    },
    [action],
  );
  return { run, busy, error };
}
