import { Button } from '../../components/Button.tsx';
import { Problem } from '../../components/Problem.tsx';
import { SpineLabel } from '../../components/SpineLabel.tsx';
import { useApi } from '../../lib/connection.tsx';
import { formatCountdown, formatDuration, formatTime } from '../../lib/format.ts';
import type { MySession, OpenSession } from '../../lib/types.ts';
import { useAction } from '../../lib/use-action.ts';
import { useNow } from '../../lib/use-now.ts';

export function SeatedCover({ session }: { session: OpenSession }) {
  const now = useNow();
  const left = Date.parse(session.expectedEndAt) - now;

  return (
    <div className="flex flex-wrap items-end gap-x-6 gap-y-5">
      <SpineLabel seat={session.seat} size="phone" />
      {session.breakEndsAt ? (
        <div>
          <h1 className="text-3xl leading-tight font-extrabold">Be back by {formatTime(session.breakEndsAt)}</h1>
          <p className="mt-1 text-lg">
            Your seat is held for <span className="tabular-nums">{formatCountdown(Date.parse(session.breakEndsAt) - now)}</span>
          </p>
        </div>
      ) : left > 0 ? (
        <div>
          <h1 className="text-3xl leading-tight font-extrabold">Yours until {formatTime(session.expectedEndAt)}</h1>
          <p className="mt-1 text-lg">{formatDuration(left)} left</p>
        </div>
      ) : (
        <div>
          <h1 className="text-3xl leading-tight font-extrabold">Your time ended at {formatTime(session.expectedEndAt)}</h1>
          <p className="mt-1 text-lg">Extend it if you can, or tap your card at the exit when you leave.</p>
        </div>
      )}
    </div>
  );
}

const REFUSAL = {
  on_break: null,
  waitlist_not_empty: 'You can extend again when nobody is waiting for a seat.',
  closing_time: 'Your seat is yours until the library closes.',
};

export function SeatedActions({
  session,
  extension,
  breakMinutes,
  onExtended,
}: {
  session: OpenSession;
  extension: MySession['extension'];
  breakMinutes?: number;
  onExtended: () => void;
}) {
  const api = useApi();
  const { run, busy, error } = useAction(async () => {
    try {
      await api.post('/me/extend');
    } finally {
      onExtended(); // also after a refusal, because it means that something has changed
    }
  });
  const until = extension && 'until' in extension ? extension.until : null;
  const refusal = extension && 'refusal' in extension ? REFUSAL[extension.refusal] : null;

  return (
    <section className="grid gap-4">
      {until && (
        <Button busy={busy} onClick={() => void run()} className="min-h-14 text-xl">
          Extend until {formatTime(until)}
        </Button>
      )}
      {refusal && <p>{refusal}</p>}
      <Problem>{error}</Problem>
      {session.status === 'active' && breakMinutes && (
        <p>
          Going out for a moment? Press Break at the exit gate, then tap your card. We hold your seat for {breakMinutes}{' '}
          minutes. If you tap without pressing Break, you give it up.
        </p>
      )}
    </section>
  );
}
