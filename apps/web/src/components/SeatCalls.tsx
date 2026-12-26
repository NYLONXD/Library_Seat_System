import { formatCountdown } from '../lib/format.ts';
import type { SeatCall } from '../lib/types.ts';
import { useLiveData } from '../lib/use-live-data.ts';
import { useNow } from '../lib/use-now.ts';
import { SeatChip } from './SeatChip.tsx';

const PAGE_MS = 8_000;

/** Calls waiting students to their seat, by the end of their roll number. Sizes follow the text around it. */
export function SeatCalls({ rows, hint }: { rows: number; hint: string }) {
  const { data: calls } = useLiveData<SeatCall[]>('/waitlist/calls', { on: ['queue'], everySeconds: 60 });
  const now = useNow();
  const open = calls?.filter((call) => Date.parse(call.expiresAt) > now) ?? [];

  // A list that does not fit turns its pages, so everyone who is called sees their number.
  // The last page is filled up with earlier rows, or the screen would jump.
  const page = Math.floor(now / PAGE_MS) % Math.max(1, Math.ceil(open.length / rows));
  const first = Math.max(0, Math.min(page * rows, open.length - rows));

  return (
    <>
      <h2 className="text-[1.3em] leading-tight font-extrabold">Seats ready</h2>
      {open.length === 0 ? (
        <p className="mt-[0.6em]">No one is being called. When a seat is ready, the end of your roll number shows here.</p>
      ) : (
        <>
          <p className="mt-[0.3em]">{hint}</p>
          <table className="mt-[0.8em] w-full leading-tight">
            <thead className="sr-only">
              <tr>
                <th>Roll number ends in</th>
                <th>Seat</th>
                <th>Time left</th>
              </tr>
            </thead>
            <tbody>
              {open.slice(first, first + rows).map((call) => (
                <tr key={call.seat} className="border-t-2 border-steel-dark/50">
                  <td className="py-[0.28em] text-[1.35em] font-extrabold tabular-nums">{call.student}</td>
                  <td className="text-[1.1em]">
                    <SeatChip code={call.seat} />
                  </td>
                  <td className="text-right tabular-nums">{formatCountdown(Date.parse(call.expiresAt) - now)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {open.length > rows && (
            <p className="mt-[0.6em] font-semibold tabular-nums">
              Showing {first + 1} to {first + rows} of {open.length}
            </p>
          )}
        </>
      )}
    </>
  );
}
