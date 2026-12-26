import { describeSeat, formatTime, ordinal } from '../../lib/format.ts';
import type { SeatRef, TapResponse, TapType } from '../../lib/types.ts';

export interface Message {
  title: string;
  lines: string[];
  /** Shown as a spine label on the colour of its level. */
  seat?: SeatRef;
  tone: 'level' | 'library' | 'refused';
}

const REJECTED = {
  unknown_card: { title: 'We do not know this card', lines: ['Ask at the help desk.'] },
  blocked_card: { title: 'This card is blocked', lines: ['Ask at the help desk.'] },
  library_closed: { title: 'The library is closed', lines: ['Come back during opening hours.'] },
};

const OFFLINE: Record<TapType, string> = {
  entry: 'Our system is offline, so we cannot give you a seat yet. We saved your tap. Look in the app a little later.',
  exit: 'Our system is offline. We saved your tap, and your seat becomes free once we are back.',
  break: 'Our system is offline. We saved your tap, and we hold your seat.',
};

/** What the kiosk says about each answer. One place, so that wording is easy to change. */
export function describeAnswer(answer: TapResponse): Message {
  switch (answer.outcome) {
    case 'allocated':
    case 'claimed':
    case 'already_seated':
    case 'resumed': {
      const title = {
        allocated: 'Go to your seat',
        claimed: 'This seat is yours now',
        already_seated: 'You already have a seat',
        resumed: 'Welcome back',
      }[answer.outcome];
      const { seat, expectedEndAt } = answer.session;
      return { title, lines: [describeSeat(seat), `Yours until ${formatTime(expectedEndAt)}`], seat, tone: 'level' };
    }
    case 'break_started':
    case 'already_on_break':
      return {
        title: `Be back by ${formatTime(answer.session.breakEndsAt!)}`,
        lines: ['Your seat is held until then. After that it goes to someone else.'],
        seat: answer.session.seat,
        tone: 'level',
      };
    case 'waitlisted':
    case 'already_waiting':
      return {
        title: `You are ${ordinal(answer.waitlist.position)} in line`,
        lines: [
          answer.waitlist.expectedAt ? `A seat is ${answer.waitlist.label}` : 'No seat is expected before closing time',
          'Come in and take a sofa on any level. We call you on the screens and in the app.',
        ],
        tone: 'library',
      };
    case 'exited':
      return { title: 'Goodbye', lines: ['Your seat is free for someone else now.'], tone: 'library' };
    case 'left_waitlist':
      return { title: 'Goodbye', lines: ['You are no longer in line for a seat.'], tone: 'library' };
    case 'nothing_to_end':
      return { title: 'Goodbye', lines: [], tone: 'library' };
    case 'ignored':
    case 'outdated':
      return { title: 'Card already read', lines: ['Walk through the gate.'], tone: 'library' };
    case 'stored_offline':
      return { title: 'Walk through', lines: [OFFLINE[answer.type]], tone: 'library' };
    case 'rejected':
      return { ...REJECTED[answer.reason], tone: 'refused' };
  }
}
