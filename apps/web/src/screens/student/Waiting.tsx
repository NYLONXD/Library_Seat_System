import { ordinal } from '../../lib/format.ts';
import type { MyWaitlist } from '../../lib/types.ts';

export function Waiting({ place }: { place: Extract<MyWaitlist, { status: 'waiting' }> }) {
  return (
    <div>
      <h1 className="text-5xl leading-[1.05] font-extrabold text-balance">You are {ordinal(place.position)} in line</h1>
      <p className="mt-3 text-xl font-semibold text-balance">
        {place.expectedAt ? `A seat is ${place.label}` : 'No seat is expected before closing time'}
      </p>
      <p className="mt-5 max-w-prose">
        Take a sofa on any level. When a seat is ready it shows here and on the level screens, and we hold it for you for a few
        minutes. The time is a guess: people leave early, stay longer or extend.
      </p>
    </div>
  );
}
