import { HoursLine } from '../../components/HoursLine.tsx';
import { LevelStack } from '../../components/LevelStack.tsx';
import type { SeatsSummary } from '../../lib/types.ts';

export function NoSeat({ hours }: { hours?: SeatsSummary['hours'] }) {
  return (
    <div>
      <h1 className="text-4xl leading-[1.05] font-extrabold text-balance">Tap your card at the entrance to get a seat</h1>
      {hours && (
        <p className="mt-3 text-lg">
          <HoursLine hours={hours} />
        </p>
      )}
    </div>
  );
}

export function FreeSeats({ levels }: { levels: SeatsSummary['levels'] }) {
  return (
    <section aria-labelledby="free-seats">
      <h2 id="free-seats" className="mb-3 text-xl font-extrabold">
        Free seats now
      </h2>
      <LevelStack levels={levels}>
        {(level) => <span className="font-extrabold tabular-nums">{level.totals.available} free</span>}
      </LevelStack>
    </section>
  );
}
