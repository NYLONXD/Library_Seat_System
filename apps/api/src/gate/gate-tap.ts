import { z } from 'zod';

/** Readers print the same UID as 04:a3:2b:1c, 04-A3-2B-1C or 04a32b1c. All are stored one way. */
export function normaliseCardUid(raw: string): string {
  return raw.replace(/[\s:-]/g, '').toUpperCase();
}

export const gateTapSchema = z.object({
  /** Created by the gate, one per tap, and sent again unchanged on every retry. */
  eventId: z.uuid(),
  cardUid: z
    .string()
    .max(64)
    .transform(normaliseCardUid)
    .pipe(z.string().regex(/^([0-9A-F]{2}){4,10}$/, 'Card UID must be 4 to 10 bytes of hex')),
  /** When the card was tapped. Earlier than now if the gate was offline. */
  occurredAt: z.iso.datetime({ offset: true }).transform((value) => new Date(value)),
});

export type GateTap = z.infer<typeof gateTapSchema>;
