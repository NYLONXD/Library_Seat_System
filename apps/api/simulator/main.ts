import { parseArgs } from 'node:util';
import { PrismaPg } from '@prisma/adapter-pg';
import { seedGates } from '../prisma/seed/gates.js';
import { seedSeats } from '../prisma/seed/seats.js';
import { seedStudents } from '../prisma/seed/students.js';
import { loadEnv } from '../src/config/env.js';
import { PrismaClient } from '../src/generated/prisma/client.js';
import { ApiClient } from './api-client.js';
import { day } from './day.js';
import { defaultSettings, leaveFree, openAllDay, reset } from './database.js';
import { rush } from './rush.js';

const HELP = `Fake students for trying out the library. The API must be running.

  npm run sim -- rush  [--students 500] [--free 100]   everyone taps in at once
  npm run sim -- day   [--students 5000] [--rate 5]    people come and go until you press Ctrl+C
  npm run sim -- open                                  keep the library open all day, to test at night
  npm run sim -- hours                                 back to the normal settings and hours
  npm run sim -- reset                                 empty the library

rush empties the library first. Every command first adds any missing demo seats and students.`;

const { positionals, values } = parseArgs({
  allowPositionals: true,
  options: {
    students: { type: 'string' },
    free: { type: 'string' },
    rate: { type: 'string', default: '5' },
    api: { type: 'string' },
  },
});

function whole(name: string, text: string, max: number): number {
  const value = Number(text);
  if (Number.isInteger(value) && value >= 1 && value <= max) return value;
  console.error(`--${name} must be a whole number from 1 to ${max}`);
  process.exit(1);
}

const command = positionals[0];
if (!command || !['rush', 'day', 'open', 'hours', 'reset'].includes(command)) {
  console.log(HELP);
  process.exit(command ? 1 : 0);
}

const env = loadEnv();
if (!env.DEMO_MODE) {
  console.error('The simulator deletes data and uses fake cards, so it only runs with DEMO_MODE=true.');
  process.exit(1);
}

const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: env.DATABASE_URL }) });
const api = new ApiClient(values.api ?? process.env.API_URL ?? `http://127.0.0.1:${env.PORT}`, env.DEMO_GATE_SECRET);

async function requireOpenLibrary(): Promise<void> {
  const { hours } = await api.summary().catch(() => {
    throw new Error('The API is not answering. Start it with: npm run dev');
  });
  if (!hours.isOpen) throw new Error('The library is closed now, so every entry would be refused. Run: npm run sim -- open');
}

try {
  await seedSeats(prisma);
  await seedStudents(prisma, 5_000);
  await seedGates(prisma, env.DEMO_GATE_SECRET);

  if (command === 'rush') {
    await requireOpenLibrary();
    await reset(prisma);
    if (values.free) await leaveFree(prisma, whole('free', values.free, 3_000));
    await rush(api, whole('students', values.students ?? '500', 5_000));
  } else if (command === 'day') {
    await requireOpenLibrary();
    const stop = new AbortController();
    process.once('SIGINT', () => stop.abort());
    await day(api, {
      students: whole('students', values.students ?? '5000', 5_000),
      perSecond: whole('rate', values.rate, 100),
      signal: stop.signal,
    });
  } else if (command === 'open') {
    await openAllDay(prisma);
    console.log('Open from midnight to 11:59 PM. Undo with: npm run sim -- hours');
  } else if (command === 'hours') {
    await defaultSettings(prisma);
    console.log('Normal hours: 8 AM to 8 PM, and to 10 PM on exam days.');
  } else {
    await reset(prisma);
    console.log('The library is empty.');
  }
} catch (error) {
  console.error((error as Error).message);
  process.exitCode = 1;
} finally {
  api.close();
  await prisma.$disconnect();
}
