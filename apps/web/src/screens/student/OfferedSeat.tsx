import { Button } from '../../components/Button.tsx';
import { Problem } from '../../components/Problem.tsx';
import { SpineLabel } from '../../components/SpineLabel.tsx';
import { useApi } from '../../lib/connection.tsx';
import { formatCountdown } from '../../lib/format.ts';
import type { MyWaitlist } from '../../lib/types.ts';
import { useAction } from '../../lib/use-action.ts';
import { useNow } from '../../lib/use-now.ts';

type Offer = Extract<MyWaitlist, { status: 'offered' }>;

export function OfferedSeat({ offer, onClaimed }: { offer: Offer; onClaimed: () => void }) {
  const api = useApi();
  const now = useNow();
  const left = Date.parse(offer.expiresAt) - now;
  const { run, busy, error } = useAction(async () => {
    try {
      await api.post('/me/claim');
    } finally {
      onClaimed();
    }
  });

  return (
    <div className="grid gap-5">
      <h1 className="text-3xl leading-tight font-extrabold">Your seat is ready</h1>
      <SpineLabel seat={offer.seat} size="phone" />
      {left > 0 ? (
        <>
          <p className="text-lg">
            Claim it in the next <strong className="tabular-nums">{formatCountdown(left)}</strong>, or it goes to the next
            student. Tapping your card beside the sofas works too.
          </p>
          <Button look="onCloth" busy={busy} onClick={() => void run()} className="min-h-14 text-xl">
            Claim seat
          </Button>
        </>
      ) : (
        <p className="text-lg">Time is up, so this seat goes to the next student. Tap your card to get back in line.</p>
      )}
      <Problem>{error}</Problem>
    </div>
  );
}
