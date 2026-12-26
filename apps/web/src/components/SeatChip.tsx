import { levelStyle } from '../lib/level.ts';

/** A seat code in a line of text, with a strip of its level's colour. */
export function SeatChip({ code }: { code: string }) {
  const level = Number(/^L(\d+)/.exec(code)?.[1] ?? 1);
  return (
    <span style={levelStyle(level)} className="inline-block border-l-8 border-(--level) pl-2 font-bold whitespace-nowrap">
      {code}
    </span>
  );
}
