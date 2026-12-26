import { expect } from 'vitest';
import type { TapResponse } from '../../src/gate/tap-result.js';
import { seatOf, TestLibrary } from './library.js';

export const STUDENTS = 500;
export const FREE_SEATS = 100;

/** Waits for every request, even if one fails, so none is still running when the next test starts. */
export async function all(taps: Promise<TapResponse>[]): Promise<TapResponse[]> {
  await Promise.allSettled(taps);
  return Promise.all(taps);
}

/**
 * 300 seats in 10 zones, with 10 seats free in each: 100 in total.
 *
 * Four API servers share the database, so nothing can pass because of in-memory state. It
 * also keeps each server under the 200 connections Windows will queue at once.
 */
export async function openCrowdedLibrary(): Promise<TestLibrary> {
  const library = await TestLibrary.open({
    layout: { levels: [1, 2], zones: ['A', 'B', 'C', 'D', 'E'], seatsPerZone: 30 },
    students: STUDENTS,
    apis: 4,
  });
  await library.setSeats({ number: { gt: 10 } }, 'blocked');
  return library;
}

export function everyoneTaps(library: TestLibrary): Promise<TapResponse[]> {
  return all(
    Array.from({ length: STUDENTS }, (_, i) =>
      library.tap(i + 1, { api: i, gate: i % 2 ? 'ENTRY-1' : 'ENTRY-2' }),
    ),
  );
}

export async function expectExactlyOneHundredSeated(
  library: TestLibrary,
  responses: TapResponse[],
): Promise<void> {
  const allocated = responses.filter((r) => r.outcome === 'allocated');
  const positions = responses.flatMap((r) => (r.outcome === 'waitlisted' ? [r.waitlist.position] : []));
  expect(allocated).toHaveLength(FREE_SEATS);
  expect(new Set(allocated.map(seatOf)).size).toBe(FREE_SEATS);
  expect(positions.sort((a, b) => a - b)).toEqual(
    Array.from({ length: STUDENTS - FREE_SEATS }, (_, i) => i + 1),
  );

  // The answers could be right while the stored data is wrong, so check that as well.
  const { prisma } = library;
  const sessions = await prisma.session.findMany({ include: { seat: true } });
  const queue = await prisma.waitlistEntry.findMany({ where: { status: 'waiting' } });
  expect(sessions).toHaveLength(FREE_SEATS);
  expect(new Set(sessions.map((s) => s.seatId)).size).toBe(FREE_SEATS);
  expect(sessions.every((s) => s.seat.status === 'occupied')).toBe(true);
  expect(new Set([...sessions, ...queue].map((row) => row.studentId)).size).toBe(STUDENTS);
  expect(await prisma.seat.count({ where: { status: 'available' } })).toBe(0);
  expect(await prisma.seat.count({ where: { status: 'occupied' } })).toBe(FREE_SEATS);
  expect(await prisma.gateEvent.count({ where: { outcome: { not: null } } })).toBe(STUDENTS);
  expect(await prisma.auditLog.count()).toBe(STUDENTS);
}
