import { randomUUID } from 'node:crypto';
import { mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import http, { type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createAgentServer } from '../src/agent-server.js';
import { HttpLibrary } from '../src/library.js';
import { PassThrough } from '../src/pass-through.js';
import type { TapAnswer, TapType } from '../src/tap.js';
import { TapForwarder } from '../src/tap-forwarder.js';
import { FileTapStore } from '../src/tap-store.js';
import { FakeLibrary } from './support/fake-library.js';

vi.mock('../src/log.js', () => ({ log: () => {} }));

const config = { GATE_ID: 'NORTH-1', GATE_KEY: 'library-key' };
const headers = { 'content-type': 'application/json', 'x-gate-id': 'NORTH-1', 'x-gate-key': 'library-key' };

let library: FakeLibrary;
let libraryUrl: URL;
let dataDir: string;
let agent: { url: string; stop: () => void };

async function startAgent(gateKey = config.GATE_KEY) {
  const forwarder = new TapForwarder(
    new FileTapStore(dataDir),
    new HttpLibrary({ ...config, GATE_KEY: gateKey, SERVER_URL: libraryUrl }),
    { answerWithinMs: 300, retryMs: 50 },
  );
  const server: Server = createAgentServer(config, forwarder, new PassThrough(libraryUrl));
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  await forwarder.start();
  const stop = () => {
    forwarder.stop();
    server.close();
    server.closeAllConnections();
  };
  agent = { url: `http://127.0.0.1:${(server.address() as AddressInfo).port}`, stop };
}

async function post(body: object, type: TapType = 'entry', extra: Record<string, string> = {}) {
  const response = await fetch(`${agent.url}/api/gate/${type}`, {
    method: 'POST',
    headers: { ...headers, ...extra },
    body: JSON.stringify(body),
  });
  return { status: response.status, body: (await response.json()) as TapAnswer };
}

const tap = async (cardUid: string, type: TapType = 'entry', eventId = randomUUID()) =>
  (await post({ eventId, cardUid }, type)).body;

const cards = () => library.processed.map(({ cardUid }) => cardUid);
const queuedFiles = () => readdir(join(dataDir, 'queue'));
const setAside = () => readdir(join(dataDir, 'set-aside'));
const status = async () => (await fetch(`${agent.url}/agent/status`)).json() as Promise<{ online: boolean; waiting: number }>;

beforeEach(async () => {
  library = new FakeLibrary();
  libraryUrl = await library.start();
  dataDir = await mkdtemp(join(tmpdir(), 'gate-agent-'));
  await startAgent();
});

afterEach(async () => {
  agent.stop();
  library.stop();
  await rm(dataDir, { recursive: true, force: true });
});

describe('while the library is reachable', () => {
  it('passes the answer on and keeps nothing', async () => {
    const answer = await tap('0A0B0C0D', 'exit');
    expect(answer).toMatchObject({ outcome: 'allocated', openGate: true, seat: 'for 0A0B0C0D' });
    expect(library.processed).toMatchObject([{ path: '/api/gate/exit', cardUid: '0A0B0C0D', offline: false }]);
    await vi.waitFor(async () => expect(await queuedFiles()).toEqual([]));
  });

  it('adds the time of the tap if the reader does not know it', async () => {
    const before = Date.now();
    await tap('A1');
    expect(Date.parse(library.processed[0]!.occurredAt)).toBeGreaterThanOrEqual(before);
  });

  it('tells the reader about a card number that makes no sense, and keeps the tap to look at', async () => {
    expect(await post({ eventId: randomUUID(), cardUid: 'nonsense' })).toMatchObject({ status: 400 });
    await vi.waitFor(async () => expect(await setAside()).toHaveLength(1));
    expect(await tap('A1')).toMatchObject({ outcome: 'allocated' });
  });

  it('refuses a wrong key, another gate and a body that is no tap', async () => {
    const body = { eventId: randomUUID(), cardUid: 'A1' };
    expect(await post(body, 'entry', { 'x-gate-key': 'guess' })).toMatchObject({ status: 401 });
    expect(await post(body, 'entry', { 'x-gate-id': 'SOUTH-1' })).toMatchObject({ status: 401 });
    expect(await post({ cardUid: 'A1' })).toMatchObject({ status: 400 });
    expect(library.processed).toEqual([]);
  });
});

describe('while the library is offline', () => {
  it('makes only the first student wait when the library does not answer at all', async () => {
    library.delayMs = 2_000;
    await tap('A1');
    const start = Date.now();
    for (const card of ['A2', 'A3', 'A4', 'A5', 'A6']) {
      expect(await tap(card)).toMatchObject({ outcome: 'stored_offline', openGate: true });
    }
    expect(Date.now() - start).toBeLessThan(750); // a wait for each of them would take 1,500 ms
    expect(await status()).toMatchObject({ online: false, waiting: 6 });

    library.delayMs = 0;
    await vi.waitFor(async () => expect(await status()).toMatchObject({ online: true, waiting: 0 }), 5_000);
    expect(cards()).toEqual(['A1', 'A2', 'A3', 'A4', 'A5', 'A6']);
    expect(await tap('A7')).toMatchObject({ outcome: 'allocated' });
  });

  it('opens the gate, keeps the taps and sends them later in order', async () => {
    library.mode = 'unreachable';
    const events = Array.from({ length: 12 }, (_, i) => ({ eventId: randomUUID(), cardUid: `CARD-${i}` }));
    for (const event of events) {
      expect((await post(event)).body).toEqual({
        eventId: event.eventId,
        outcome: 'stored_offline',
        openGate: true,
        replayed: false,
        type: 'entry',
      });
    }
    expect(await queuedFiles()).toHaveLength(12);
    expect(await status()).toMatchObject({ online: false, waiting: 12 });

    library.mode = 'up';
    await vi.waitFor(() => expect(library.processed).toHaveLength(12));
    expect(library.processed.map(({ eventId }) => eventId)).toEqual(events.map(({ eventId }) => eventId));
    expect(library.processed.every(({ offline }) => offline)).toBe(true);
    await vi.waitFor(async () => expect(await queuedFiles()).toEqual([]));
    expect(await tap('LIVE')).toMatchObject({ outcome: 'allocated' });
    expect(library.processed.at(-1)).toMatchObject({ cardUid: 'LIVE', offline: false });
  });

  it('opens at once, without a wait for each student, when it knows there is no connection', async () => {
    library.mode = 'unreachable';
    await tap('FIRST');
    await vi.waitFor(async () => expect(await status()).toMatchObject({ online: false }));
    const started = performance.now();
    await tap('SECOND');
    expect(performance.now() - started).toBeLessThan(250);
  });

  it('still has the taps, and their times, after a restart', async () => {
    library.mode = 'unreachable';
    const occurredAt = '2026-03-02T09:15:00.000Z';
    await post({ eventId: randomUUID(), cardUid: 'ONE', occurredAt });
    await tap('TWO', 'exit');
    agent.stop();
    await writeFile(join(dataDir, 'queue', '000000000003.json.tmp'), '{"half'); // the power went out here

    library.mode = 'up';
    await startAgent();
    await vi.waitFor(() => expect(cards()).toEqual(['ONE', 'TWO']));
    expect(library.processed).toMatchObject([{ occurredAt, offline: true }, { path: '/api/gate/exit', offline: true }]);
    await vi.waitFor(async () => expect(await queuedFiles()).toEqual([]));
  });

  it('starts even if a stored tap is damaged', async () => {
    agent.stop();
    await writeFile(join(dataDir, 'queue', '000000000001.json'), '{"dama');
    await startAgent();
    expect(await setAside()).toHaveLength(1);
    expect(await tap('A1')).toMatchObject({ outcome: 'allocated' });
  });

  it('keeps every tap if the library does not accept its key', async () => {
    agent.stop();
    await startAgent('old-key');
    expect(await tap('A1')).toMatchObject({ outcome: 'stored_offline', openGate: true });
    agent.stop();
    await startAgent(); // with the right key
    await vi.waitFor(() => expect(cards()).toEqual(['A1']));
  });

  it('keeps taps while the server is up but the library is not', async () => {
    library.mode = 'broken';
    await tap('A1');
    await new Promise((resolve) => setTimeout(resolve, 600)); // many more tries than a single bad tap gets
    expect(await queuedFiles()).toHaveLength(1);
    library.mode = 'up';
    await vi.waitFor(() => expect(cards()).toEqual(['A1']));
  });
});

describe('when things go wrong half way', () => {
  it('sends the same event again if the answer got lost, so it counts once', async () => {
    library.mode = 'loses-answers';
    const eventId = randomUUID();
    const answer = tap('A1', 'entry', eventId);
    await vi.waitFor(() => expect(library.processed).toHaveLength(1));
    library.mode = 'up';
    expect(await answer).toMatchObject({ eventId, outcome: 'allocated', replayed: true });
    expect(library.processed).toHaveLength(1);
  });

  it('does not store a tap twice if the reader sends it again', async () => {
    library.mode = 'unreachable';
    const eventId = randomUUID();
    await tap('A1', 'entry', eventId);
    await tap('A1', 'entry', eventId);
    expect(await queuedFiles()).toHaveLength(1);
  });

  it('sets aside a tap that always breaks the library, so the others get through', async () => {
    const bad = randomUUID();
    library.poison.add(bad);
    await tap('BAD', 'entry', bad);
    await tap('GOOD');
    await vi.waitFor(() => expect(cards()).toEqual(['GOOD']), 5_000);
    expect(await setAside()).toEqual([`${bad}.json`]);
    expect(JSON.parse(await readFile(join(dataDir, 'set-aside', `${bad}.json`), 'utf8'))).toMatchObject({
      cardUid: 'BAD',
      reason: 'answered 500: bug',
    });
  });
});

describe('the stream of answers for the screen', () => {
  async function listen(): Promise<TapAnswer[]> {
    const response = await fetch(`${agent.url}/api/gate/answers`, { headers });
    expect(response.status).toBe(200);
    const heard: TapAnswer[] = [];
    void (async () => {
      let text = '';
      for await (const chunk of response.body!.pipeThrough(new TextDecoderStream())) {
        const lines = (text + chunk).split('\n');
        text = lines.pop()!;
        for (const line of lines) if (line) heard.push(JSON.parse(line) as TapAnswer);
      }
    })().catch(() => {});
    return heard;
  }
  const outcomes = (heard: TapAnswer[]) => heard.map(({ outcome, seat }) => seat ?? outcome);

  it('needs the key', async () => {
    expect((await fetch(`${agent.url}/api/gate/answers`)).status).toBe(401);
  });

  it('shows the taps of every reader at this gate', async () => {
    const heard = await listen();
    await tap('A1');
    await tap('B2');
    await vi.waitFor(() => expect(outcomes(heard)).toEqual(['for A1', 'for B2']));
  });

  it('shows a late answer while the student is still there', async () => {
    const heard = await listen();
    library.delayMs = 500;
    expect(await tap('A1')).toMatchObject({ outcome: 'stored_offline' });
    await vi.waitFor(() => expect(outcomes(heard)).toEqual(['stored_offline', 'for A1']));
  });

  it('never shows a late answer to the next student', async () => {
    const heard = await listen();
    library.mode = 'unreachable';
    await tap('A1');
    await tap('B2');
    library.mode = 'up';
    await vi.waitFor(() => expect(cards()).toEqual(['A1', 'B2']));
    await vi.waitFor(() => expect(heard.length).toBeGreaterThanOrEqual(3));
    expect(outcomes(heard)).toEqual(['stored_offline', 'stored_offline', 'for B2']);
  });
});

describe('everything else', () => {
  it('comes from the library, so the kiosk page can be opened through the agent', async () => {
    expect(await (await fetch(`${agent.url}/kiosk?x=1`)).text()).toBe('page /kiosk?x=1');
  });

  it('cannot be used to reach another server', async () => {
    const text = await new Promise<string>((resolve, reject) => {
      const { hostname, port } = new URL(agent.url);
      http
        .get({ hostname, port, path: '//example.com/secret' }, (response) => {
          let body = '';
          response.on('data', (chunk) => (body += chunk)).on('end', () => resolve(body));
        })
        .on('error', reject);
    });
    expect(text).toBe('page //example.com/secret');
  });

  it('shows a page that tries again while there is no connection', async () => {
    library.mode = 'unreachable';
    const response = await fetch(`${agent.url}/kiosk`);
    expect(response.status).toBe(502);
    expect(await response.text()).toContain('http-equiv="refresh"');
  });

  it('includes live connections', async () => {
    const { hostname, port } = new URL(agent.url);
    const heard = await new Promise<string>((resolve, reject) => {
      const request = http.request({ hostname, port, path: '/socket.io/?x=1', headers: { connection: 'Upgrade', upgrade: 'test' } });
      request.on('upgrade', (_response, socket, head) => {
        let text = head.toString();
        socket.write('ping');
        socket.on('data', (data) => {
          text += data;
          if (!text.includes('echo')) return;
          socket.destroy();
          resolve(text);
        });
      });
      request.on('error', reject).end();
    });
    expect(heard).toBe('hello /socket.io/?x=1echo ping');
  });
});
