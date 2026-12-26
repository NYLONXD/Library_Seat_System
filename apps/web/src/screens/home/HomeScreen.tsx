import { Link } from 'react-router';
import { Logo } from '../../brand/Logo.tsx';
import { HoursLine } from '../../components/HoursLine.tsx';
import { LevelStack } from '../../components/LevelStack.tsx';
import { Problem } from '../../components/Problem.tsx';
import { ConnectionProvider } from '../../lib/connection.tsx';
import type { SeatsSummary } from '../../lib/types.ts';
import { useLiveData } from '../../lib/use-live-data.ts';
import { useTitle } from '../../lib/use-title.ts';

const SCREENS = [
  { to: '/student', name: 'My seat', about: 'For students, on a phone' },
  { to: '/staff', name: 'Staff panel', about: 'Seat map, overstays and settings' },
  { to: '/kiosk', name: 'Gate kiosk', about: 'For the screen beside a card reader' },
];

/** Keeps the logo, the title and the lists on one left edge. */
const column = 'mx-auto max-w-6xl px-6';

export function HomeScreen() {
  useTitle('Library seats');
  return (
    <ConnectionProvider>
      <Home />
    </ConnectionProvider>
  );
}

function Home() {
  const { data: summary, error } = useLiveData<SeatsSummary>('/seats/summary', { on: ['seats', 'queue'], everySeconds: 60 });

  return (
    <main>
      <Logo className={`${column} py-5 text-[min(1.25rem,3.5vw)]`} />
      <div className="bg-brand text-paper">
        <div className={`${column} py-10 lg:py-14`}>
          <h1 className="text-6xl leading-none font-extrabold tracking-tight">Library seats</h1>
          <p className="mt-4 text-lg">{summary ? <HoursLine hours={summary.hours} /> : !error && 'Loading…'}</p>
          <Problem className="mt-4">{error?.message}</Problem>
        </div>
      </div>

      <div className={`${column} grid gap-12 py-12 lg:grid-cols-[1fr_1.1fr] lg:gap-20 lg:py-16`}>
        <ul className="grid content-start gap-6">
          {SCREENS.map(({ to, name, about }) => (
            <li key={to}>
              <Link to={to} className="text-2xl font-extrabold text-brand underline decoration-2 underline-offset-4">
                {name}
              </Link>
              <p>{about}</p>
            </li>
          ))}
        </ul>

        {summary && (
          <section aria-labelledby="levels" className="text-xl">
            <h2 id="levels" className="mb-3 font-extrabold">
              Free seats now
            </h2>
            <LevelStack levels={summary.levels}>
              {({ level, totals }) => (
                <span className="flex items-baseline gap-5">
                  <span className="font-extrabold tabular-nums">{totals.available}</span>
                  <Link to={`/display/${level}`} className="text-base underline underline-offset-4">
                    Open screen
                  </Link>
                </span>
              )}
            </LevelStack>
          </section>
        )}
      </div>
    </main>
  );
}
