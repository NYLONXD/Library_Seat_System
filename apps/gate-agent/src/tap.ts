import { z } from 'zod';

export const TAP_TYPES = ['entry', 'exit', 'break'] as const;
export type TapType = (typeof TAP_TYPES)[number];

/** A tap as card readers send it. The library checks the rest, such as the card number. */
export const tapBodySchema = z.object({
  eventId: z.uuid(),
  cardUid: z.string().min(1).max(64),
  occurredAt: z.iso.datetime({ offset: true }).optional(),
  offline: z.boolean().default(false),
});

export interface Tap {
  type: TapType;
  eventId: string;
  cardUid: string;
  occurredAt: string;
  /** True if the gate had to open before the library answered. */
  offline: boolean;
}

/** The library's answer, passed on as it is, or `stored_offline` from the agent itself. */
export interface TapAnswer {
  eventId: string;
  outcome: string;
  openGate: boolean;
  [detail: string]: unknown;
}

export function storedOffline({ eventId, type }: Tap): TapAnswer {
  return { eventId, outcome: 'stored_offline', openGate: true, replayed: false, type };
}
