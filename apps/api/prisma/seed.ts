import { PrismaPg } from '@prisma/adapter-pg';
import { loadEnv } from '../src/config/env.js';
import { PrismaClient } from '../src/generated/prisma/client.js';
import { seedGates } from './seed/gates.js';
import { seedSeats } from './seed/seats.js';
import { seedStudents } from './seed/students.js';

const DEMO_STUDENTS = 5_000;

const env = loadEnv();
const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: env.DATABASE_URL }) });

try {
  console.log(`Seats added: ${await seedSeats(prisma)}`);

  // Demo cards and guessable gate keys must never reach a real library.
  if (!env.DEMO_MODE) {
    console.log('DEMO_MODE is off: demo students and gates skipped.');
  } else {
    console.log(`Students added: ${await seedStudents(prisma, DEMO_STUDENTS)}`);
    const webUrl = process.env.WEB_URL ?? 'http://localhost:5173';
    console.log('\nOpen a gate kiosk (the link contains that gate\'s key):');
    for (const { id, key } of await seedGates(prisma, env.DEMO_GATE_SECRET)) {
      console.log(`  ${id.padEnd(8)} ${webUrl}/kiosk#gate=${id}&key=${key}`);
    }
    console.log(`\nSign in with password "${env.DEMO_PASSWORD}" as: admin, staff, or S00001 to S05000`);
  }
} finally {
  await prisma.$disconnect();
}
