import { useState } from 'react';
import { Button } from '../../components/Button.tsx';
import { HoursLine } from '../../components/HoursLine.tsx';
import { LevelStack } from '../../components/LevelStack.tsx';
import { SeatCalls } from '../../components/SeatCalls.tsx';
import type { SeatsSummary } from '../../lib/types.ts';
import { useLiveData } from '../../lib/use-live-data.ts';
import type { KioskConfig } from './kiosk-config.ts';

export function IdleKiosk({
  config,
  isBreak,
  onBreak,
  onCard,
  onForget,
}: {
  config: KioskConfig;
  isBreak: boolean;
  onBreak: (isBreak: boolean) => void;
  onCard: (uid: string) => void;
  onForget: () => void;
}) {
  const { data: summary } = useLiveData<SeatsSummary>('/seats/summary', { on: ['seats', 'queue'], everySeconds: 60 });

  const title = {
    entry: 'Tap your card to get a seat',
    exit: isBreak ? 'Now tap your card' : 'Tap your card to leave',
    sofa: 'Is a seat ready for you? Tap your card',
  }[config.use];

  return (
    <div className="col-start-1 row-start-2 grid grid-rows-[1fr_auto]">
      <div className="grid portrait:grid-rows-[1fr_auto] landscape:grid-cols-[1.15fr_1fr]">
        <h1 className="grid items-center bg-brand p-[7vmin] text-[min(12vh,8vw)] leading-[0.98] font-extrabold tracking-tight text-balance text-paper portrait:py-[3.5vh] portrait:text-[min(7vh,11vw)]">
          {title}
        </h1>
        <div className="grid items-center bg-steel p-[7vmin] portrait:py-[3.5vh]">
          {summary && config.use === 'entry' && (
            <section aria-label="Free seats" className="text-[min(4.4vh,3.4vw)] portrait:text-[min(4.4vh,5vw)]">
              <LevelStack levels={summary.levels}>
                {(level) => <span className="font-extrabold tabular-nums">{level.totals.available} free</span>}
              </LevelStack>
            </section>
          )}
          {config.use === 'exit' && <BreakSwitch isBreak={isBreak} minutes={summary?.breakMinutes} onChange={onBreak} />}
          {config.use === 'sofa' && (
            <section className="text-[min(3.1vh,2.6vw)] portrait:text-[min(2.5vh,4.4vw)]">
              <SeatCalls rows={4} hint="Find the end of your roll number." />
            </section>
          )}
        </div>
      </div>

      <footer className="flex flex-wrap items-center justify-between gap-x-8 gap-y-3 bg-paper px-[7vmin] py-4">
        <p className="font-semibold">{summary && <HoursLine hours={summary.hours} />}</p>
        <CardNumberForm onCard={onCard} />
        <button type="button" onClick={onForget} className="min-h-11 text-ink-soft underline underline-offset-4">
          Gate {config.gate}: change
        </button>
      </footer>
    </div>
  );
}

/** Large, because a student who overlooks it gives up their seat. */
function BreakSwitch({
  isBreak,
  minutes,
  onChange,
}: {
  isBreak: boolean;
  minutes?: number;
  onChange: (isBreak: boolean) => void;
}) {
  const heldFor = minutes ? `${minutes} minutes` : 'a while';
  return (
    <div className="grid gap-[2.5vmin] text-[min(3.4vh,4vw)] leading-snug">
      <p>
        {isBreak ? `We hold your seat for ${heldFor}.` : `Coming back soon? Press Break first, and we hold your seat for ${heldFor}.`}
      </p>
      <Button
        look={isBreak ? 'outline' : 'solid'}
        onClick={() => onChange(!isBreak)}
        className="min-h-[30vh] rounded-lg px-[1em] text-[min(9vh,11vw)] leading-none font-extrabold portrait:min-h-[18vh]"
      >
        {isBreak ? 'Cancel break' : 'Break'}
      </Button>
    </div>
  );
}

/** For trying the kiosk without a reader, and for a card the reader cannot read. */
function CardNumberForm({ onCard }: { onCard: (uid: string) => void }) {
  const [uid, setUid] = useState('');
  return (
    <form
      className="flex items-center gap-2"
      onSubmit={(event) => {
        event.preventDefault();
        if (uid.trim()) onCard(uid.trim());
        setUid('');
      }}
    >
      <label htmlFor="card-number">No reader? Card number</label>
      <input
        id="card-number"
        autoComplete="off"
        className="min-h-11 w-48 rounded-md border-2 border-ink px-3"
        value={uid}
        onChange={(event) => setUid(event.target.value)}
      />
      <Button type="submit" look="outline">
        Tap
      </Button>
    </form>
  );
}
