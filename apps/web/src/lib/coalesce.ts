/**
 * Wraps `run` so that a flood of calls becomes a steady trickle. The first call runs at
 * once. Calls made while it is running, or within `gapMs` after it, become one more run.
 */
export function coalesce(run: () => Promise<void>, gapMs: number) {
  let busy = false;
  let again = false;
  let stopped = false;

  async function call(): Promise<void> {
    if (stopped) return;
    if (busy) {
      again = true;
      return;
    }
    busy = true;
    await run();
    await new Promise((resolve) => setTimeout(resolve, gapMs));
    busy = false;
    if (again) {
      again = false;
      void call();
    }
  }

  return {
    call: () => void call(),
    stop: () => {
      stopped = true;
    },
  };
}
