import { randomBytes, randomUUID } from 'node:crypto';
import type { AddressInfo } from 'node:net';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { PrismaPg } from '@prisma/adapter-pg';
import { inject } from 'vitest';
import { demoGateKey, seedGates } from '../../prisma/seed/gates.js';
import { type Layout, seedSeats } from '../../prisma/seed/seats.js';
import { demoCardUid, demoStudentNo } from '../../prisma/seed/students.js';
import { AppModule } from '../../src/app.module.js';
import { Clock } from '../../src/common/clock.js';
import { ENV, type Env } from '../../src/config/env.js';
import type { TapResponse } from '../../src/gate/tap-result.js';
import { PrismaClient, type SeatStatus } from '../../src/generated/prisma/client.js';
import { Housekeeper } from '../../src/jobs/housekeeper.service.js';
import { databaseUrl, withClient } from './postgres.js';

const GATE_SECRET = 'test-secret';
export const PASSWORD = 'test-password';

/** 2:30 PM on a normal day in the library's time zone, so it closes in five and a half hours. */
const START = new Date('2026-03-02T09:00:00.000Z');

export class FakeClock extends Clock {
  private time = START;

  now(): Date {
    return this.time;
  }

  set(time: Date | string): void {
    this.time = new Date(time);
  }

  advanceMinutes(minutes: number): void {
    this.time = new Date(this.time.getTime() + minutes * 60_000);
  }
}

export interface TapOptions {
  type?: 'entry' | 'exit' | 'break';
  gate?: string;
  card?: string;
  eventId?: string;
  occurredAt?: Date;
  api?: number;
}

/** A small library with its own database and one or more API processes sharing it. */
export class TestLibrary {
  private constructor(
    readonly prisma: PrismaClient,
    readonly clock: FakeClock,
    private readonly apps: INestApplication[],
    readonly urls: string[],
  ) {}

  static async open(options: { layout: Layout; students: number; apis?: number }): Promise<TestLibrary> {
    const serverUrl = inject('serverUrl');
    const prefix = inject('databasePrefix');
    const name = `${prefix}${randomBytes(4).toString('hex')}`;
    await withClient(serverUrl, (client) => client.query(`CREATE DATABASE ${name} TEMPLATE ${prefix}template`));

    const url = databaseUrl(serverUrl, name);
    const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: url, max: 2 }) });
    await seedSeats(prisma, options.layout);
    await seedGates(prisma, GATE_SECRET);
    const numbers = Array.from({ length: options.students }, (_, i) => i + 1);
    const students = await prisma.student.createManyAndReturn({
      data: numbers.map((n) => ({ studentNo: demoStudentNo(n), name: `Student ${n}` })),
    });
    await prisma.card.createMany({
      data: students.map((s) => ({ studentId: s.id, uid: demoCardUid(Number(s.studentNo.slice(1))) })),
    });

    const clock = new FakeClock();
    const env: Env = {
      DATABASE_URL: url,
      DATABASE_POOL_SIZE: 5,
      PORT: 3000,
      JWT_SECRET: 'a-secret-that-is-only-used-by-tests',
      LIBRARY_TIMEZONE: 'Asia/Kolkata',
      DEMO_MODE: true,
      DEMO_PASSWORD: PASSWORD,
      DEMO_GATE_SECRET: GATE_SECRET,
      RUN_JOBS: false,
    };
    const apps: INestApplication[] = [];
    const urls: string[] = [];
    for (let i = 0; i < (options.apis ?? 1); i++) {
      const module = await Test.createTestingModule({ imports: [AppModule] })
        .overrideProvider(ENV)
        .useValue(env)
        .overrideProvider(Clock)
        .useValue(clock)
        .compile();
      const app = module.createNestApplication();
      await app.listen(0, '127.0.0.1');
      apps.push(app);
      urls.push(`http://127.0.0.1:${(app.getHttpServer().address() as AddressInfo).port}`);
    }
    return new TestLibrary(prisma, clock, apps, urls);
  }

  async close(): Promise<void> {
    await Promise.all(this.apps.map((app) => app.close()));
    await this.prisma.$disconnect();
  }

  /** Empties the library between tests: every seat free, nobody seated or waiting. */
  async reset(): Promise<void> {
    this.clock.set(START);
    await this.prisma.$executeRaw`TRUNCATE sessions, waitlist, gate_events, audit_log, settings RESTART IDENTITY`;
    await this.prisma.seat.updateMany({ data: { status: 'available' } });
    await this.prisma.card.updateMany({ data: { status: 'active' } });
    await this.prisma.student.updateMany({ data: { preferredLevel: null, preferredZone: null } });
  }

  /** Runs the background job once, as if its 30 seconds had passed. */
  async runJob(): Promise<void> {
    await this.apps[0]!.get(Housekeeper).runOnce();
  }

  request(method: string, path: string, options: { token?: string; body?: unknown } = {}): Promise<Response> {
    return fetch(`${this.urls[0]}${path}`, {
      method,
      headers: {
        ...(options.body === undefined ? {} : { 'content-type': 'application/json' }),
        ...(options.token ? { authorization: `Bearer ${options.token}` } : {}),
      },
      body: options.body === undefined ? undefined : JSON.stringify(options.body),
    });
  }

  /** Sends a GET and returns the parsed body. */
  async get<T = any>(path: string, token?: string): Promise<T> {
    const response = await this.request('GET', path, { token });
    if (!response.ok) throw new Error(`${response.status}: ${await response.text()}`);
    return (await response.json()) as T;
  }

  /** Signs in as `staff`, `admin` or student n, and returns the token. */
  async signIn(who: 'staff' | 'admin' | number): Promise<string> {
    const username = typeof who === 'number' ? demoStudentNo(who) : who;
    const response = await this.request('POST', '/auth/login', { body: { username, password: PASSWORD } });
    if (!response.ok) throw new Error(`${response.status}: ${await response.text()}`);
    return ((await response.json()) as { token: string }).token;
  }

  post(body: unknown, headers: Record<string, string>, api = 0, type = 'entry'): Promise<Response> {
    return fetch(`${this.urls[api % this.urls.length]}/gate/${type}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', ...headers },
      body: JSON.stringify(body),
    });
  }

  gateHeaders(gate = 'ENTRY-1'): Record<string, string> {
    return { 'x-gate-id': gate, 'x-gate-key': demoGateKey(GATE_SECRET, gate) };
  }

  /** Taps student n's card, at an entry gate unless another type is given, and returns the answer. */
  async tap(n: number, options: TapOptions = {}): Promise<TapResponse> {
    const type = options.type ?? 'entry';
    const body = {
      eventId: options.eventId ?? randomUUID(),
      cardUid: options.card ?? demoCardUid(n),
      occurredAt: (options.occurredAt ?? this.clock.now()).toISOString(),
    };
    const gate = options.gate ?? (type === 'entry' ? 'ENTRY-1' : 'EXIT-1');
    const response = await this.post(body, this.gateHeaders(gate), options.api, type);
    if (response.status !== 200) throw new Error(`${response.status}: ${await response.text()}`);
    return (await response.json()) as TapResponse;
  }

  /** The status of a seat, by its code. */
  async statusOf(code: string): Promise<SeatStatus> {
    return (await this.prisma.seat.findUniqueOrThrow({ where: { code } })).status;
  }

  async setSeats(where: { level?: number; zone?: string; number?: { gt: number } }, status: SeatStatus) {
    await this.prisma.seat.updateMany({ where, data: { status } });
  }

  async prefer(n: number, preferredLevel: number | null, preferredZone: string | null): Promise<void> {
    await this.prisma.student.update({
      where: { studentNo: demoStudentNo(n) },
      data: { preferredLevel, preferredZone },
    });
  }
}

/** The seat code in an answer, or its outcome if no seat was given. */
export function seatOf(response: TapResponse): string {
  return 'session' in response ? response.session.seat.code : response.outcome;
}
