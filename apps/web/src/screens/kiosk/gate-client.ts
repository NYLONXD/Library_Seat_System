import { readError } from '../../lib/api.ts';
import type { TapResponse, TapType } from '../../lib/types.ts';
import type { KioskConfig } from './kiosk-config.ts';

/** A version 4 UUID. crypto.randomUUID is missing on pages opened by IP address over plain HTTP. */
function newEventId(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6]! & 0x0f) | 0x40;
  bytes[8] = (bytes[8]! & 0x3f) | 0x80;
  const hex = Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
  return hex.replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/, '$1-$2-$3-$4-$5');
}

const gateHeaders = (config: KioskConfig) => ({ 'x-gate-id': config.gate, 'x-gate-key': config.key });

/** Goes to the gate agent if this page was opened through one, and straight to the library otherwise. */
export async function sendTap(config: KioskConfig, type: TapType, cardUid: string): Promise<TapResponse> {
  let response: Response;
  try {
    response = await fetch(`/api/gate/${type}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', ...gateHeaders(config) },
      body: JSON.stringify({ eventId: newEventId(), cardUid, occurredAt: new Date().toISOString() }),
      signal: AbortSignal.timeout(8_000),
    });
  } catch {
    throw new Error('No connection. Ask staff to open the gate.');
  }
  if (response.status === 400) throw new Error('That is not a card number. Try again.');
  if (response.status === 401) throw new Error('This kiosk has the wrong key. Ask staff to set it up again.');
  if (!response.ok) throw await readError(response);
  return (await response.json()) as TapResponse;
}

/** False if there is no agent: then this address is just another page of the web app. */
async function hasAgent(): Promise<boolean> {
  const response = await fetch('/agent/status');
  return response.headers.get('content-type')?.startsWith('application/json') ?? false;
}

/**
 * Shows the taps of a card reader that sends them to the gate agent itself, such as the
 * ESP32. The agent adds one line of JSON per answer to a response that never ends.
 */
export function followAgent(config: KioskConfig, onAnswer: (answer: TapResponse) => void): () => void {
  const stop = new AbortController();

  async function follow(): Promise<void> {
    const response = await fetch('/api/gate/answers', { headers: gateHeaders(config), signal: stop.signal });
    if (!response.ok || !response.body) return;
    const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
    let text = '';
    for (;;) {
      const { value, done } = await reader.read();
      if (done) return;
      const lines = (text + value).split('\n');
      text = lines.pop()!;
      for (const line of lines) if (line) onAnswer(JSON.parse(line) as TapResponse);
    }
  }

  void (async () => {
    while (!stop.signal.aborted) {
      try {
        if (!(await hasAgent())) return;
        await follow();
      } catch {
        // The agent cannot be reached now. After a power cut the kiosk can start before it.
      }
      await new Promise((resolve) => setTimeout(resolve, 2_000));
    }
  })();
  return () => stop.abort();
}
