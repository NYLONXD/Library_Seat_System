/** What the API sends. Times are ISO strings. */

export type SeatStatus = 'available' | 'held' | 'occupied' | 'blocked';

export interface SeatRef {
  id: number;
  code: string;
  level: number;
  zone: string;
  number: number;
}

export interface Seat extends SeatRef {
  status: SeatStatus;
}

export type SeatCounts = Record<SeatStatus, number>;

export interface SeatsSummary {
  hours: { opensAt: string; closesAt: string; isExamDay: boolean; isOpen: boolean };
  breakMinutes: number;
  waiting: number;
  totals: SeatCounts;
  levels: { level: number; totals: SeatCounts; zones: ({ zone: string } & SeatCounts)[] }[];
}

export interface SeatCall {
  /** The last four characters of the student number. */
  student: string;
  seat: string;
  level: number;
  expiresAt: string;
}

export interface OpenSession {
  id: string;
  status: 'active' | 'on_break' | 'ended';
  startedAt: string;
  expectedEndAt: string;
  breakEndsAt: string | null;
  seat: SeatRef;
}

export interface Eta {
  expectedAt: string | null;
  label: string;
}

export type ExtensionRefusal = 'on_break' | 'waitlist_not_empty' | 'closing_time';

export interface MySession {
  session: OpenSession | null;
  extension: { until: string } | { refusal: ExtensionRefusal } | null;
}

export type MyWaitlist =
  | { status: 'none' }
  | ({ status: 'waiting'; position: number } & Eta)
  | { status: 'offered'; seat: SeatRef; expiresAt: string };

export interface Preferences {
  preferredLevel: number | null;
  preferredZone: string | null;
}

export type TapType = 'entry' | 'exit' | 'break';

export type TapResponse = { eventId: string; openGate: boolean; replayed: boolean } & (
  | {
      outcome: 'allocated' | 'already_seated' | 'resumed' | 'claimed' | 'break_started' | 'already_on_break';
      session: OpenSession;
    }
  | { outcome: 'waitlisted' | 'already_waiting'; waitlist: { position: number } & Eta }
  | { outcome: 'exited' | 'left_waitlist' | 'nothing_to_end' | 'ignored' | 'outdated' }
  | { outcome: 'rejected'; reason: 'unknown_card' | 'blocked_card' | 'library_closed' }
  /** Sent by the gate agent, not by the API, when the API cannot be reached. */
  | { outcome: 'stored_offline'; type: TapType }
);

export interface StudentName {
  studentNo: string;
  name: string;
}

export interface StaffSession {
  id: string;
  status: 'active' | 'on_break';
  startedAt: string;
  expectedEndAt: string;
  breakEndsAt: string | null;
  overstayFlaggedAt: string | null;
  student: StudentName;
}

export interface SeatDetails extends Seat {
  session: StaffSession | null;
  offer: { offerExpiresAt: string; student: StudentName } | null;
}

export interface QueueEntry {
  id: number;
  status: 'waiting' | 'offered';
  joinedAt: string;
  offerExpiresAt: string | null;
  student: StudentName;
  offeredSeat: { code: string } | null;
}

export interface Attention {
  overstayed: (StaffSession & { seat: SeatRef })[];
  queue: QueueEntry[];
}

export interface Settings {
  sessionMinutes: number;
  extensionMinutes: number;
  breakMinutes: number;
  offerMinutes: number;
  duplicateTapSeconds: number;
  jobSeconds: number;
  opensAt: string;
  closesAt: string;
  examClosesAt: string;
  examPeriods: { from: string; to: string }[];
}

export type Role = 'student' | 'staff' | 'admin';

export interface User {
  id: string;
  name: string;
  role: Role;
}
