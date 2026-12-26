import { randomBytes } from 'node:crypto';
import { PrismaPg } from '@prisma/adapter-pg';
import { loadEnv } from '../src/config/env.js';
import { hashGateKey } from '../src/gate/gate-key.js';
import { PrismaClient } from '../src/generated/prisma/client.js';

// Registers a gate, or gives an existing one a new key. The key is shown once and only its hash is kept.
const [id, name] = process.argv.slice(2);
if (!id || !name || !/^[A-Z0-9-]{1,32}$/.test(id)) {
  console.error('Usage: npm run gate:add -- <GATE-ID> "<name>"   (id: capital letters, digits and dashes)');
  process.exit(1);
}

const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: loadEnv().DATABASE_URL }) });
const key = randomBytes(32).toString('hex');
const keyHash = hashGateKey(key);
await prisma.gateDevice.upsert({ where: { id }, create: { id, name, keyHash }, update: { name, keyHash } });
await prisma.$disconnect();
console.log(`Gate ${id} is ready. Copy its key now, it will not be shown again:\n${key}`);
