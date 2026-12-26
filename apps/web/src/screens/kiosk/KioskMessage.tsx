import { SpineLabel } from '../../components/SpineLabel.tsx';
import { levelStyle } from '../../lib/level.ts';
import type { Message } from './describe-answer.ts';

/** A refused card turns the screen yellow, because red would only look like the university. */
const TONES = { level: 'bg-(--level) text-paper', library: 'bg-brand text-paper', refused: 'bg-hold text-ink' };

/** Fills the screen with the colour of the student's level, like the cover of a book. */
export function KioskMessage({ message }: { message: Message }) {
  const { title, lines, seat, tone } = message;
  return (
    <section
      style={seat && levelStyle(seat.level)}
      className={`flex h-full flex-col justify-center gap-[6vmin] p-[7vmin] landscape:flex-row landscape:items-center landscape:justify-start landscape:gap-[9vmin] ${TONES[tone]}`}
    >
      {seat && <SpineLabel seat={seat} size="hero" />}
      <div className="max-w-[22ch] text-[min(4.6vh,4.2vw)] leading-snug font-semibold">
        <h1 className="mb-[0.5em] text-[2.1em] leading-[1.05] font-extrabold text-balance">{title}</h1>
        {lines.map((line) => (
          <p key={line} className="mb-[0.35em]">
            {line}
          </p>
        ))}
      </div>
    </section>
  );
}
