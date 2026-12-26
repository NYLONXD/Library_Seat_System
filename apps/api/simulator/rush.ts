import type { ApiClient } from './api-client.js';

/** Many students tapping in at the same moment. Fails if any seat is given out twice. */
export async function rush(api: ApiClient, students: number): Promise<void> {
  console.log(`${students} students tap in at the same moment...`);
  const started = performance.now();
  const responses = await Promise.all(
    Array.from({ length: students }, (_, i) => api.tap(i + 1, 'entry', i % 2 ? 'ENTRY-1' : 'ENTRY-2')),
  );
  const seconds = (performance.now() - started) / 1000;

  const outcomes: Record<string, number> = {};
  const seats: string[] = [];
  for (const response of responses) {
    outcomes[response.outcome] = (outcomes[response.outcome] ?? 0) + 1;
    if ('session' in response) seats.push(response.session.seat.code);
  }
  console.table(outcomes);

  const duplicates = seats.length - new Set(seats).size;
  console.log(`Seats given out twice: ${duplicates}. All answered in ${seconds.toFixed(1)} s.`);
  if (duplicates > 0) process.exitCode = 1;
}
