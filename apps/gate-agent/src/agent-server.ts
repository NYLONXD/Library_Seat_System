import { timingSafeEqual } from 'node:crypto';
import http, { type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import { z } from 'zod';
import type { Config } from './config.js';
import type { PassThrough } from './pass-through.js';
import { TAP_TYPES, type TapAnswer, tapBodySchema, type TapType } from './tap.js';
import { type TapForwarder, TapRefused } from './tap-forwarder.js';

const TAP_PATH = new RegExp(`^/api/gate/(${TAP_TYPES.join('|')})$`);
const MAX_BODY_BYTES = 10_000;
const HEARTBEAT_MS = 20_000;

class HttpError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

/**
 * Takes taps exactly as the library's own API does: same addresses, headers and bodies.
 * Card readers and the kiosk page work the same with an agent as without one.
 */
export function createAgentServer(
  config: Pick<Config, 'GATE_ID' | 'GATE_KEY'>,
  forwarder: TapForwarder,
  passThrough: PassThrough,
): Server {
  async function takeTap(type: TapType, request: IncomingMessage): Promise<TapAnswer> {
    requireKey(request, config);
    const body = tapBodySchema.safeParse(await readJson(request));
    if (!body.success) throw new HttpError(400, z.prettifyError(body.error));
    return forwarder.accept({ type, ...body.data, occurredAt: body.data.occurredAt ?? new Date().toISOString() });
  }

  async function handle(request: IncomingMessage, response: ServerResponse): Promise<void> {
    const path = request.url!.split('?')[0]!;
    const type = TAP_PATH.exec(path)?.[1] as TapType | undefined;
    if (type && request.method === 'POST') {
      sendJson(response, 200, await takeTap(type, request));
    } else if (path === '/api/gate/answers' && request.method === 'GET') {
      requireKey(request, config);
      streamAnswers(forwarder, response);
    } else if (path === '/agent/status') {
      sendJson(response, 200, { gate: config.GATE_ID, ...forwarder.status });
    } else {
      passThrough.request(request, response);
    }
  }

  const server = http.createServer((request, response) => {
    handle(request, response).catch((error: Error) => {
      const status = error instanceof HttpError ? error.status : error instanceof TapRefused ? 400 : 500;
      sendJson(response, status, { statusCode: status, message: error.message });
    });
  });
  server.on('upgrade', (request, socket, head) => passThrough.upgrade(request, socket, head));
  return server;
}

function requireKey(request: IncomingMessage, { GATE_ID, GATE_KEY }: Pick<Config, 'GATE_ID' | 'GATE_KEY'>): void {
  const given = Buffer.from(String(request.headers['x-gate-key'] ?? ''));
  const expected = Buffer.from(GATE_KEY);
  const isRight = given.length === expected.length && timingSafeEqual(given, expected);
  if (request.headers['x-gate-id'] !== GATE_ID || !isRight) throw new HttpError(401, 'Unknown gate or wrong key');
}

async function readJson(request: IncomingMessage): Promise<unknown> {
  let text = '';
  request.setEncoding('utf8');
  for await (const chunk of request) {
    text += chunk;
    if (text.length > MAX_BODY_BYTES) throw new HttpError(413, 'Too long for a tap');
  }
  try {
    return JSON.parse(text);
  } catch {
    throw new HttpError(400, 'Not valid JSON');
  }
}

function sendJson(response: ServerResponse, status: number, body: unknown): void {
  response.writeHead(status, { 'content-type': 'application/json', 'cache-control': 'no-store' }).end(JSON.stringify(body));
}

/** One line of JSON per answer, for as long as the screen listens. */
function streamAnswers(forwarder: TapForwarder, response: ServerResponse): void {
  const write = (answer: TapAnswer) => response.write(`${JSON.stringify(answer)}\n`);
  response.writeHead(200, { 'content-type': 'application/x-ndjson', 'cache-control': 'no-store' });
  response.write('\n');
  forwarder.answers.on('answer', write);
  const heartbeat = setInterval(() => response.write('\n'), HEARTBEAT_MS);
  response.on('close', () => {
    forwarder.answers.off('answer', write);
    clearInterval(heartbeat);
  });
}
