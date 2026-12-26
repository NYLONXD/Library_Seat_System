import { setTimeout as sleep } from 'node:timers/promises';
import type { TapResponse } from '../src/gate/tap-result.js';
import type { ApiClient, TapType } from './api-client.js';

type Place = 'outside' | 'seated' | 'on_break' | 'waiting';

const pick = <T>(items: readonly T[]): T => items[Math.floor(Math.random() * items.length)]!;

/** Where a student is after a tap was answered. Null means nothing changed. */
function placeAfter(outcome: TapResponse['outcome']): Place | null {
  switch (outcome) {
    case 'allocated':
    case 'already_seated':
    case 'resumed':
    case 'claimed':
      return 'seated';
    case 'break_started':
    case 'already_on_break':
      return 'on_break';
    case 'waitlisted':
    case 'already_waiting':
      return 'waiting';
    case 'exited':
    case 'left_waitlist':
    case 'nothing_to_end':
      return 'outside';
    case 'ignored':
    case 'outdated':
    case 'rejected':
      return null;
  }
}

/** What a student in each place might do next. Repeated entries make an action more likely. */
const NEXT: Record<Place, readonly { type: TapType; gates: readonly string[] }[]> = {
  outside: [{ type: 'entry', gates: ['ENTRY-1', 'ENTRY-2'] }],
  on_break: [{ type: 'entry', gates: ['ENTRY-1', 'ENTRY-2'] }],
  seated: [
    { type: 'exit', gates: ['EXIT-1', 'EXIT-2'] },
    { type: 'exit', gates: ['EXIT-1', 'EXIT-2'] },
    { type: 'break', gates: ['EXIT-1', 'EXIT-2'] },
  ],
  waiting: [
    { type: 'entry', gates: ['SOFA-1', 'SOFA-2', 'SOFA-3', 'SOFA-4'] },
    { type: 'entry', gates: ['SOFA-1', 'SOFA-2', 'SOFA-3', 'SOFA-4'] },
    { type: 'exit', gates: ['EXIT-1', 'EXIT-2'] },
  ],
};

/** Students coming and going at random until stopped, to watch the screens move. */
export async function day(api: ApiClient, options: { students: number; perSecond: number; signal: AbortSignal }) {
  const places = new Map<number, Place>();
  const busy = new Set<number>();
  let taps = 0;
  let errors = 0;

  console.log(`About ${options.perSecond} taps a second from ${options.students} students. Press Ctrl+C to stop.`);
  const report = setInterval(async () => {
    const summary = await api.summary().catch(() => null);
    if (!summary) return;
    const { available, occupied, held } = summary.totals;
    console.log(`${taps} taps, ${errors} errors | free ${available}, occupied ${occupied}, held ${held}, waiting ${summary.waiting}`);
  }, 5_000);

  while (!options.signal.aborted) {
    const student = 1 + Math.floor(Math.random() * options.students);
    const action = pick(NEXT[places.get(student) ?? 'outside']);
    if (!busy.has(student)) {
      busy.add(student);
      api
        .tap(student, action.type, pick(action.gates))
        .then(
          ({ outcome }) => {
            taps++;
            places.set(student, placeAfter(outcome) ?? places.get(student) ?? 'outside');
          },
          (error: Error) => {
            if (errors++ === 0) console.error(error.message);
          },
        )
        .finally(() => busy.delete(student));
    }
    await sleep(1_000 / options.perSecond, undefined, { signal: options.signal }).catch(() => {});
  }
  clearInterval(report);
}
