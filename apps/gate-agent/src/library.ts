import type { Config } from './config.js';
import type { Tap, TapAnswer } from './tap.js';

export type SendResult =
  | { kind: 'answered'; answer: TapAnswer }
  /** The library looked at this tap and will never take it. */
  | { kind: 'refused'; reason: string }
  /** Not processed, so it must be sent again. `isServerError`: the library was reached, but something broke. */
  | { kind: 'failed'; reason: string; isServerError: boolean };

export interface Library {
  send(tap: Tap): Promise<SendResult>;
  isHealthy(): Promise<boolean>;
}

/** Long enough for the busiest moment of the day. */
const TIMEOUT_MS = 15_000;

export class HttpLibrary implements Library {
  constructor(private readonly config: Pick<Config, 'SERVER_URL' | 'GATE_ID' | 'GATE_KEY'>) {}

  async send({ type, ...body }: Tap): Promise<SendResult> {
    let status: number;
    let answer: (Partial<TapAnswer> & { message?: unknown }) | null;
    try {
      const response = await fetch(new URL(`/api/gate/${type}`, this.config.SERVER_URL), {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'x-gate-id': this.config.GATE_ID,
          'x-gate-key': this.config.GATE_KEY,
        },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      status = response.status;
      answer = parse(await response.text());
    } catch (error) {
      const { cause, message } = error as Error;
      return { kind: 'failed', reason: cause instanceof Error ? cause.message || message : message, isServerError: false };
    }

    // Something else on the network can also answer 200, such as a Wi-Fi login page.
    if (status === 200 && answer?.eventId === body.eventId) return { kind: 'answered', answer: answer as TapAnswer };
    const reason = answer?.message ? `answered ${status}: ${String(answer.message)}` : `answered ${status}`;
    if (status === 400 || status === 409) return { kind: 'refused', reason };
    return { kind: 'failed', reason, isServerError: status >= 500 };
  }

  async isHealthy(): Promise<boolean> {
    const response = await fetch(new URL('/api/health', this.config.SERVER_URL), {
      signal: AbortSignal.timeout(TIMEOUT_MS),
    }).catch(() => null);
    return response?.ok ?? false;
  }
}

function parse(text: string): Record<string, unknown> | null {
  try {
    return JSON.parse(text) as Record<string, unknown>;
  } catch {
    return null;
  }
}
