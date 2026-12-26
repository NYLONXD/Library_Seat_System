import { createHmac } from 'node:crypto';
import { hashGateKey } from '../../src/gate/gate-key.js';
import type { PrismaClient } from '../../src/generated/prisma/client.js';

/** `use` tells the kiosk screen what to show. The API does not need it. */
export const DEMO_GATES = [
  { id: 'ENTRY-1', name: 'Main entrance, left', use: 'entry' },
  { id: 'ENTRY-2', name: 'Main entrance, right', use: 'entry' },
  { id: 'EXIT-1', name: 'Main exit, left', use: 'exit' },
  { id: 'EXIT-2', name: 'Main exit, right', use: 'exit' },
  // Readers beside the sofas, where waiting students claim the seat they are offered.
  { id: 'SOFA-1', name: 'Level 1 sofas', use: 'sofa' },
  { id: 'SOFA-2', name: 'Level 2 sofas', use: 'sofa' },
  { id: 'SOFA-3', name: 'Level 3 sofas', use: 'sofa' },
  { id: 'SOFA-4', name: 'Level 4 sofas', use: 'sofa' },
] as const;

/** Gives each demo gate its own key without storing any key in the repository. */
export function demoGateKey(secret: string, gateId: string): string {
  return createHmac('sha256', secret).update(gateId).digest('hex');
}

export interface DemoGate {
  id: string;
  use: 'entry' | 'exit' | 'sofa';
  key: string;
}

export async function seedGates(prisma: PrismaClient, secret: string): Promise<DemoGate[]> {
  const keys = DEMO_GATES.map((gate) => ({ ...gate, key: demoGateKey(secret, gate.id) }));
  for (const { id, name, key } of keys) {
    const keyHash = hashGateKey(key);
    await prisma.gateDevice.upsert({ where: { id }, create: { id, name, keyHash }, update: { keyHash } });
  }
  return keys.map(({ id, use, key }) => ({ id, use, key }));
}
