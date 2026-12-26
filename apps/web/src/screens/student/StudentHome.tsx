import { useEffect } from 'react';
import { Logo } from '../../brand/Logo.tsx';
import { Problem } from '../../components/Problem.tsx';
import { levelStyle } from '../../lib/level.ts';
import type { MySession, MyWaitlist, SeatsSummary, User } from '../../lib/types.ts';
import { useLiveData } from '../../lib/use-live-data.ts';
import { FreeSeats, NoSeat } from './NoSeat.tsx';
import { OfferedSeat } from './OfferedSeat.tsx';
import { PreferencesForm } from './PreferencesForm.tsx';
import { SeatedActions, SeatedCover } from './Seated.tsx';
import { Waiting } from './Waiting.tsx';

/** One question per screen: do I have a seat, am I being offered one, or am I waiting? */
export function StudentHome({ user, onSignOut }: { user: User; onSignOut: () => void }) {
  // Waiting times shift as other students come and go, so they are loaded again every 30 seconds.
  const mine = useLiveData<MySession>('/me/session', { on: ['me'], everySeconds: 60 });
  const place = useLiveData<MyWaitlist>('/waitlist/me', { on: ['me'], everySeconds: 30 });
  const summary = useLiveData<SeatsSummary>('/seats/summary', { everySeconds: 30 });

  const session = mine.data?.session;
  const offer = place.data?.status === 'offered' ? place.data : null;
  const waiting = place.data?.status === 'waiting' ? place.data : null;
  const seat = session?.seat ?? offer?.seat;
  const isLoaded = mine.data && place.data;
  const error = mine.error ?? place.error;

  const isOffered = offer !== null;
  useEffect(() => {
    if (isOffered) navigator.vibrate?.([200, 100, 200]);
  }, [isOffered]);

  const reload = () => {
    mine.reload();
    place.reload();
  };

  return (
    <main className="mx-auto grid min-h-dvh max-w-xl grid-rows-[auto_auto_1fr] bg-paper">
      <Logo className="px-6 py-4 text-[min(0.875rem,3.5vw)]" />
      <div style={seat && levelStyle(seat.level)} className={`px-6 pt-4 pb-8 text-paper ${seat ? 'bg-(--level)' : 'bg-brand'}`}>
        <div className="mb-6 flex items-center justify-between gap-4">
          <p className="font-semibold">{user.name}</p>
          <button type="button" onClick={onSignOut} className="min-h-11 underline underline-offset-4">
            Sign out
          </button>
        </div>
        {!isLoaded ? (
          !error && <p>Loading your seat…</p>
        ) : session ? (
          <SeatedCover session={session} />
        ) : offer ? (
          <OfferedSeat offer={offer} onClaimed={reload} />
        ) : waiting ? (
          <Waiting place={waiting} />
        ) : (
          <NoSeat hours={summary.data?.hours} />
        )}
        {error && <Problem className="mt-6">{error.message}</Problem>}
      </div>

      <div className="grid content-start gap-10 px-6 py-8">
        {session && (
          <SeatedActions
            session={session}
            extension={mine.data!.extension}
            breakMinutes={summary.data?.breakMinutes}
            onExtended={reload}
          />
        )}
        {summary.data && isLoaded && !seat && !waiting && <FreeSeats levels={summary.data.levels} />}
        {summary.data && <PreferencesForm levels={summary.data.levels} />}
      </div>
    </main>
  );
}
