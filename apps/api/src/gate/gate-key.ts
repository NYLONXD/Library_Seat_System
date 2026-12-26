import { createHash, timingSafeEqual } from 'node:crypto';

/**
 * Gate keys are long random strings, so a plain SHA-256 is enough. Slow password hashes
 * exist to protect short, guessable secrets, and would add delay to every tap.
 */
export function hashGateKey(key: string): string {
  return createHash('sha256').update(key).digest('hex');
}

export function gateKeyMatches(key: string, storedHash: string): boolean {
  return timingSafeEqual(Buffer.from(hashGateKey(key), 'hex'), Buffer.from(storedHash, 'hex'));
}
