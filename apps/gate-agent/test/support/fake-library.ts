import http, { type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { text } from 'node:stream/consumers';

export type Mode = 'up' | 'unreachable' | 'broken' | 'loses-answers';

interface Received {
  path: string;
  eventId: string;
  cardUid: string;
  occurredAt: string;
  offline: boolean;
}

/** Stands in for the library's API. Like the real one, it processes each event only once. */
export class FakeLibrary {
  mode: Mode = 'up';
  delayMs = 0;
  /** Events that always make it answer 500. */
  readonly poison = new Set<string>();
  /** Every tap that was processed, in order. */
  readonly processed: Received[] = [];
  readonly requests: string[] = [];
  private readonly server: Server;

  constructor() {
    this.server = http.createServer(async (request, response) => {
      if (this.mode === 'unreachable') return void request.socket.destroy();
      this.requests.push(request.url!);
      const json = (status: number, body: unknown) => response.writeHead(status).end(JSON.stringify(body));
      if (this.mode === 'broken') return void json(503, { message: 'starting' });
      if (request.url === '/api/health') return void json(200, { status: 'ok' });
      if (!request.url!.startsWith('/api/gate/')) return void response.writeHead(200).end(`page ${request.url}`);

      if (request.headers['x-gate-key'] !== 'library-key') return void json(401, { message: 'wrong key' });
      const tap = JSON.parse(await text(request)) as Received;
      if (this.delayMs) await new Promise((resolve) => setTimeout(resolve, this.delayMs));
      if (tap.cardUid === 'nonsense') return void json(400, { message: 'Card UID must be hex' });
      if (this.poison.has(tap.eventId)) return void json(500, { message: 'bug' });

      const isReplay = this.processed.some(({ eventId }) => eventId === tap.eventId);
      if (!isReplay) this.processed.push({ ...tap, path: request.url! });
      if (this.mode === 'loses-answers') return void request.socket.destroy();
      json(200, { eventId: tap.eventId, outcome: 'allocated', openGate: true, replayed: isReplay, seat: `for ${tap.cardUid}` });
    });
    this.server.on('upgrade', (request, socket) => {
      socket.write('HTTP/1.1 101 Switching Protocols\r\nUpgrade: test\r\nConnection: Upgrade\r\n\r\n');
      socket.write(`hello ${request.url}`);
      socket.on('data', (data) => socket.write(`echo ${data}`)).on('error', () => {});
    });
  }

  async start(): Promise<URL> {
    await new Promise<void>((resolve) => this.server.listen(0, '127.0.0.1', resolve));
    return new URL(`http://127.0.0.1:${(this.server.address() as AddressInfo).port}`);
  }

  stop(): void {
    this.server.close();
    this.server.closeAllConnections();
  }
}
