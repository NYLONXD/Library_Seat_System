import type { ReactNode } from 'react';
import { Button } from '../../components/Button.tsx';
import { ConfirmButton } from '../../components/ConfirmButton.tsx';
import { Problem } from '../../components/Problem.tsx';
import { useApi } from '../../lib/connection.tsx';
import { formatDuration, formatTime } from '../../lib/format.ts';
import { levelStyle } from '../../lib/level.ts';
import type { SeatDetails, StaffSession } from '../../lib/types.ts';
import { useAction } from '../../lib/use-action.ts';
import { useLiveData } from '../../lib/use-live-data.ts';
import { useNow } from '../../lib/use-now.ts';

/** Who has this seat, and what staff can do about it. */
export function SeatPanel({ seatId, onClose }: { seatId: number; onClose: () => void }) {
  const api = useApi();
  const { data: seat, error, reload } = useLiveData<SeatDetails>(`/admin/seats/${seatId}`, {
    on: ['seats', 'sessions', 'queue'],
  });
  const action = useAction(async (path: string) => {
    try {
      await api.post(path);
    } finally {
      reload();
    }
  });

  if (!seat) return <Problem>{error?.message}</Problem>;
  return (
    <section aria-label={`Seat ${seat.code}`} style={levelStyle(seat.level)} className="rounded-lg border-t-[0.75rem] border-(--level) bg-steel p-5">
      <div className="mb-4 flex items-center justify-between">
        <h2 className="text-3xl font-extrabold">{seat.code}</h2>
        <button type="button" onClick={onClose} className="min-h-11 px-1 underline underline-offset-4">
          Close
        </button>
      </div>
      <div className="grid justify-items-start gap-5">
        {seat.session ? (
          <SessionFacts session={seat.session} />
        ) : seat.offer ? (
          <Facts
            rows={[
              ['Held for', `${seat.offer.student.name}, ${seat.offer.student.studentNo}`],
              ['Until', formatTime(seat.offer.offerExpiresAt)],
            ]}
          />
        ) : (
          <p>{seat.status === 'blocked' ? 'Blocked. Nobody is given this seat.' : 'Free.'}</p>
        )}

        {seat.session && (
          <ConfirmButton
            key={seat.session.id}
            label="Release seat"
            question={`End the session of ${seat.session.student.name}? The seat goes to the next student at once.`}
            busy={action.busy}
            onConfirm={() => void action.run(`/admin/sessions/${seat.session!.id}/release`)}
          />
        )}
        {seat.status === 'available' && (
          <Button look="outline" busy={action.busy} onClick={() => void action.run(`/admin/seats/${seat.id}/block`)}>
            Block seat
          </Button>
        )}
        {seat.status === 'blocked' && (
          <Button look="outline" busy={action.busy} onClick={() => void action.run(`/admin/seats/${seat.id}/unblock`)}>
            Unblock seat
          </Button>
        )}
        <Problem>{action.error ?? error?.message}</Problem>
      </div>
    </section>
  );
}

function SessionFacts({ session }: { session: StaffSession }) {
  const now = useNow(10_000);
  const over = now - Date.parse(session.expectedEndAt);
  return (
    <Facts
      rows={[
        ['Student', `${session.student.name}, ${session.student.studentNo}`],
        ['Since', formatTime(session.startedAt)],
        over > 0
          ? ['Time ended', <strong className="text-alert">{`${formatTime(session.expectedEndAt)}, ${formatDuration(over)} ago`}</strong>]
          : ['Until', `${formatTime(session.expectedEndAt)}, ${formatDuration(-over)} left`],
        ...(session.breakEndsAt ? [['On a break until', formatTime(session.breakEndsAt)] as [string, ReactNode]] : []),
      ]}
    />
  );
}

function Facts({ rows }: { rows: [string, ReactNode][] }) {
  return (
    <dl className="grid grid-cols-[auto_1fr] gap-x-5 gap-y-1.5">
      {rows.map(([name, value]) => (
        <div key={name} className="contents">
          <dt className="text-ink-soft">{name}</dt>
          <dd className="font-semibold">{value}</dd>
        </div>
      ))}
    </dl>
  );
}
