import { useEffect, useRef } from 'react';

/** A key press more than this long after the last one starts a new card. */
const PAUSE_MS = 2_000;

/**
 * USB card readers act as a keyboard: they type the card number and press Enter. This
 * listens on the whole page, so a tap works no matter what was touched last.
 */
export function useCardReader(onCard: (uid: string) => void): void {
  const handler = useRef(onCard);
  useEffect(() => {
    handler.current = onCard;
  });

  useEffect(() => {
    let typed = '';
    let last = 0;
    const onKey = (event: KeyboardEvent) => {
      if (event.target instanceof HTMLInputElement || event.ctrlKey || event.altKey || event.metaKey) return;
      if (event.timeStamp - last > PAUSE_MS) typed = '';
      last = event.timeStamp;
      if (event.key === 'Enter' && typed) {
        event.preventDefault(); // or Enter would also press the button that has focus
        handler.current(typed);
        typed = '';
      } else if (event.key.length === 1) {
        typed += event.key;
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, []);
}
