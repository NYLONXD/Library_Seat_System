import type { CSSProperties } from 'react';

/** How many level colours brand/colours.css has. After the last one they start again. */
const COLOURS = 5;

/** Sets --level to the cloth colour of a level, for classes such as bg-(--level). */
export function levelStyle(level: number): CSSProperties {
  return { '--level': `var(--color-level-${level % COLOURS})` } as CSSProperties;
}
