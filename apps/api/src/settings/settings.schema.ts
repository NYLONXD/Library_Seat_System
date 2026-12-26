import { z } from 'zod';

const minutes = (max: number) => z.number().int().min(1).max(max);
const timeOfDay = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Use 24-hour time, for example 20:00');

const examPeriod = z
  .strictObject({ from: z.iso.date(), to: z.iso.date() })
  .refine((period) => period.from <= period.to, 'An exam period must end on or after its first day');

/**
 * Every value an admin can change, with its default and allowed range.
 * To add one, add a line here. The database stores only the values that were changed.
 */
export const settingsSchema = z
  .strictObject({
    sessionMinutes: minutes(24 * 60).default(4 * 60),
    extensionMinutes: minutes(24 * 60).default(60),
    breakMinutes: minutes(240).default(20),
    /** How long a freed seat is held for the student it was offered to. */
    offerMinutes: minutes(240).default(10),
    duplicateTapSeconds: z.number().int().min(0).max(60).default(5),
    jobSeconds: z.number().int().min(5).max(300).default(30),
    opensAt: timeOfDay.default('08:00'),
    closesAt: timeOfDay.default('20:00'),
    /** Closing time on the days in `examPeriods`. */
    examClosesAt: timeOfDay.default('22:00'),
    examPeriods: z.array(examPeriod).max(50).default([]),
  })
  .refine((s) => s.opensAt < s.closesAt && s.opensAt < s.examClosesAt, 'The library must close after it opens');

export type Settings = z.infer<typeof settingsSchema>;
