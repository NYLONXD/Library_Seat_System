import { useState } from 'react';
import { Button } from './Button.tsx';

/** For actions that affect a student straight away. Asks once more, in place. */
export function ConfirmButton({
  label,
  question,
  busy,
  onConfirm,
}: {
  label: string;
  question: string;
  busy: boolean;
  onConfirm: () => void;
}) {
  const [asking, setAsking] = useState(false);
  if (!asking) {
    return (
      <Button look="outline" onClick={() => setAsking(true)}>
        {label}
      </Button>
    );
  }
  return (
    <div className="grid gap-3">
      <p className="font-semibold">{question}</p>
      <div className="flex gap-3">
        <Button autoFocus look="danger" busy={busy} onClick={onConfirm}>
          {label}
        </Button>
        <Button look="outline" onClick={() => setAsking(false)}>
          Cancel
        </Button>
      </div>
    </div>
  );
}
