import { randomUUID } from 'node:crypto';
import http from 'node:http';
import { setTimeout as sleep } from 'node:timers/promises';
import { demoGateKey } from '../prisma/seed/gates.js';
import { demoCardUid } from '../prisma/seed/students.js';
import type { TapResponse } from '../src/gate/tap-result.js';
import type { SeatsSummary } from '../src/seat-map/seat-map.service.js';

export type TapType = 'entry' | 'exit' | 'break';

/** Talks to the API the way real gates do. */
export class ApiClient {
  // Windows refuses more than about 200 new connections at once, so extra taps wait for a free one.
  private readonly agent = new http.Agent({ keepAlive: true, maxSockets: 150 });

  constructor(
    private readonly baseUrl: string,
    private readonly gateSecret: string,
  ) {}

  async tap(student: number, type: TapType, gate: string): Promise<TapResponse> {
    const body = { eventId: randomUUID(), cardUid: demoCardUid(student), occurredAt: new Date().toISOString() };
    const headers = { 'x-gate-id': gate, 'x-gate-key': demoGateKey(this.gateSecret, gate) };
    // Safe to repeat, because the API processes each event only once.
    return this.whileUnreachable(() => this.send('POST', `/gate/${type}`, body, headers));
  }

  /** Waits for the API if it is still starting. */
  async ready(): Promise<SeatsSummary> {
    return this.whileUnreachable(() => this.summary());
  }

  summary(): Promise<SeatsSummary> {
    return this.send('GET', '/seats/summary');
  }

  close(): void {
    this.agent.destroy();
  }

  /** Tries again for about 15 seconds if there is no connection. Any answer ends the wait. */
  private async whileUnreachable<T>(request: () => Promise<T>): Promise<T> {
    for (let attempt = 1; ; attempt++) {
      try {
        return await request();
      } catch (error) {
        const isConnectionError = typeof (error as NodeJS.ErrnoException).code === 'string';
        if (!isConnectionError || attempt === 15) throw error;
        await sleep(1_000);
      }
    }
  }

  private send<T>(method: string, path: string, body?: unknown, headers: Record<string, string> = {}): Promise<T> {
    const data = body === undefined ? undefined : JSON.stringify(body);
    return new Promise((resolve, reject) => {
      const request = http.request(
        this.baseUrl + path,
        {
          method,
          agent: this.agent,
          headers: data ? { ...headers, 'content-type': 'application/json', 'content-length': Buffer.byteLength(data) } : headers,
        },
        (response) => {
          let text = '';
          response.setEncoding('utf8');
          response.on('data', (chunk: string) => (text += chunk));
          response.on('end', () => {
            if (response.statusCode === 200) resolve(JSON.parse(text) as T);
            else reject(new Error(`${method} ${path} answered ${response.statusCode}: ${text}`));
          });
        },
      );
      request.on('error', reject);
      request.end(data);
    });
  }
}
