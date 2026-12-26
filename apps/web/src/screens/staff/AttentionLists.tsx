import { SeatChip } from '../../components/SeatChip.tsx';
import { formatDuration, formatTime } from '../../lib/format.ts';
import type { Attention, SeatRef } from '../../lib/types.ts';
import { useNow } from '../../lib/use-now.ts';

const SHOWN = 30;

export function AttentionLists({ attention, onShowSeat }: { attention: Attention; onShowSeat: (seat: SeatRef) => void }) {
  const now = useNow(30_000);
  const { overstayed, queue } = attention;

  return (
    <>
      <section aria-labelledby="overstayed">
        <h2 id="overstayed" className="border-b-4 border-brand pb-1 text-xl font-extrabold">
          Past their time: {overstayed.length}
        </h2>
        {overstayed.length === 0 && <p className="pt-3">Nobody has stayed too long.</p>}
        <ul>
          {overstayed.slice(0, SHOWN).map((session) => (
            <li key={session.id} className="border-b-2 border-steel">
              <button
                type="button"
                onClick={() => onShowSeat(session.seat)}
                className="grid w-full grid-cols-[7rem_1fr_auto] items-baseline gap-3 py-2.5 text-left hover:bg-steel"
              >
                <SeatChip code={session.seat.code} />
                <span className="truncate">{session.student.name}</span>
                <span className="font-semibold whitespace-nowrap text-alert tabular-nums">
                  {formatDuration(now - Date.parse(session.expectedEndAt))} over
                </span>
              </button>
            </li>
          ))}
        </ul>
        <More count={overstayed.length - SHOWN} />
      </section>

      <QueueList id="called" title="Called to a seat" empty="No seat is on offer." entries={queue.filter((entry) => entry.offeredSeat)} />
      <QueueList id="waiting" title="Waiting for a seat" empty="Nobody is waiting." entries={queue.filter((entry) => !entry.offeredSeat)} />
    </>
  );
}

function QueueList({ id, title, empty, entries }: { id: string; title: string; empty: string; entries: Attention['queue'] }) {
  return (
    <section aria-labelledby={id}>
      <h2 id={id} className="border-b-4 border-brand pb-1 text-xl font-extrabold">
        {title}: {entries.length}
      </h2>
      {entries.length === 0 && <p className="pt-3">{empty}</p>}
      <ol>
        {entries.slice(0, SHOWN).map((entry) => (
          <li key={entry.id} className="grid grid-cols-[1fr_auto] gap-x-3 border-b-2 border-steel py-2.5">
            <span className="truncate font-semibold">{entry.student.name}</span>
            <span className="text-right text-ink-soft tabular-nums">since {formatTime(entry.joinedAt)}</span>
            <span className="text-ink-soft">{entry.student.studentNo}</span>
            {entry.offeredSeat && (
              <span className="text-right">
                <SeatChip code={entry.offeredSeat.code} /> until {formatTime(entry.offerExpiresAt!)}
              </span>
            )}
          </li>
        ))}
      </ol>
      <More count={entries.length - SHOWN} />
    </section>
  );
}

function More({ count }: { count: number }) {
  return count > 0 ? <p className="pt-3 font-semibold">and {count} more</p> : null;
}
