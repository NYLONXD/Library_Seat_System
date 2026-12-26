import http, { type IncomingMessage, type ServerResponse } from 'node:http';
import https from 'node:https';
import type { Duplex } from 'node:stream';
import { urlToHttpOptions } from 'node:url';

const TIMEOUT_MS = 10_000;

/** Kept simple and self-contained: it is what a kiosk shows if it starts while the network is down. */
const OFFLINE_PAGE = `<!doctype html><html lang="en"><meta charset="utf-8"><meta http-equiv="refresh" content="5">
<title>No connection</title><body style="font:2rem sans-serif;margin:3rem"><h1>The library system cannot be reached</h1>
<p>This page tries again every five seconds.</p></body></html>`;

/** Hands everything that is not a tap to the library, so the kiosk page can be opened through the agent. */
export class PassThrough {
  constructor(private readonly server: URL) {}

  request(request: IncomingMessage, response: ServerResponse): void {
    const upstream = this.open(request);
    upstream.on('response', (answer) => {
      response.writeHead(answer.statusCode!, answer.headers);
      answer.pipe(response);
      answer.on('error', () => response.destroy());
    });
    upstream.on('error', () => {
      if (response.headersSent) response.destroy();
      else response.writeHead(502, { 'content-type': 'text/html; charset=utf-8' }).end(OFFLINE_PAGE);
    });
    response.on('close', () => upstream.destroy());
    request.pipe(upstream);
  }

  /** WebSocket connections, which the live updates use. */
  upgrade(request: IncomingMessage, socket: Duplex, head: Buffer): void {
    const upstream = this.open(request);
    const close = () => {
      socket.destroy();
      upstream.destroy();
    };
    upstream.on('upgrade', (answer, server, firstBytes) => {
      const headers = answer.rawHeaders.map((text, i) => (i % 2 ? `${text}\r\n` : `${text}: `)).join('');
      socket.write(`HTTP/1.1 101 Switching Protocols\r\n${headers}\r\n`);
      socket.write(firstBytes);
      server.write(head);
      server.pipe(socket).pipe(server);
      server.on('error', close).on('close', close);
    });
    upstream.on('response', close); // the library did not want a WebSocket
    upstream.on('error', close);
    socket.on('error', close).on('close', close);
    upstream.end();
  }

  private open(request: IncomingMessage) {
    const { request: send } = this.server.protocol === 'https:' ? https : http;
    const upstream = send({
      // The address asked for is only ever used as a path, so a request cannot choose another server.
      ...urlToHttpOptions(this.server),
      path: request.url,
      method: request.method,
      headers: { ...request.headers, host: this.server.host },
    });
    // Only for getting an answer at all. Live connections stay open for hours.
    const timer = setTimeout(() => upstream.destroy(new Error('No answer')), TIMEOUT_MS);
    upstream.once('close', () => clearTimeout(timer));
    upstream.once('response', () => clearTimeout(timer));
    upstream.once('upgrade', () => clearTimeout(timer));
    return upstream;
  }
}
