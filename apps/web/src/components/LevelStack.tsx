import type { ReactNode } from 'react';
import { levelStyle } from '../lib/level.ts';
import type { SeatsSummary } from '../lib/types.ts';

/** The building as a stack of books: the top level on top, each in its own cloth. */
export function LevelStack({
  levels,
  children,
}: {
  levels: SeatsSummary['levels'];
  /** What to show at the end of each book. */
  children: (level: SeatsSummary['levels'][number]) => ReactNode;
}) {
  return (
    <ul className="grid gap-1">
      {levels.toReversed().map((level) => (
        <li
          key={level.level}
          style={levelStyle(level.level)}
          className="flex items-center justify-between gap-6 rounded-r-md rounded-l-sm bg-(--level) px-5 py-3 text-paper"
        >
          <span className="font-bold">Level {level.level}</span>
          {children(level)}
        </li>
      ))}
    </ul>
  );
}
