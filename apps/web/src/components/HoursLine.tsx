import { formatTime } from '../lib/format.ts';
import type { SeatsSummary } from '../lib/types.ts';

export function HoursLine({ hours }: { hours: SeatsSummary['hours'] }) {
  if (!hours.isOpen) return <>Closed. Opens at {formatTime(hours.opensAt)}</>;
  return (
    <>
      Open until {formatTime(hours.closesAt)}
      {hours.isExamDay && ', later for exams'}
    </>
  );
}
