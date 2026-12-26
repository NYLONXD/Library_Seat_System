import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { UnconnectedDirectory } from '../src/auth/unconnected-directory.js';
import { settingsSchema } from '../src/settings/settings.schema.js';
import { seatOf, TestLibrary } from './support/library.js';

describe('roles, students and admin', () => {
  let library: TestLibrary;
  let tokens: { student: string; staff: string; admin: string };
  beforeAll(async () => {
    library = await TestLibrary.open({ layout: { levels: [1, 2], zones: ['A'], seatsPerZone: 1 }, students: 6 });
    tokens = {
      student: await library.signIn(1),
      staff: await library.signIn('staff'),
      admin: await library.signIn('admin'),
    };
  });
  afterAll(() => library.close());
  beforeEach(() => library.reset());

  const status = async (method: string, path: string, token?: string, body?: unknown) =>
    (await library.request(method, path, { token, body })).status;
  const seatId = async (code: string) => (await library.prisma.seat.findUniqueOrThrow({ where: { code } })).id;

  describe('sign in', () => {
    it('says that the accounts are made up, so that nobody types a real password', async () => {
      expect(await library.get('/auth/accounts')).toEqual({ isDemo: true });
      expect(new UnconnectedDirectory().isDemo).toBe(false);
    });

    it('refuses a wrong password and a student the library does not know', async () => {
      const login = (username: string, password: string) =>
        status('POST', '/auth/login', undefined, { username, password });
      expect(await login('staff', 'wrong')).toBe(401);
      expect(await login('S99999', 'test-password')).toBe(401);
    });

    it('stops guessing after 10 attempts a minute on one account', async () => {
      const guess = () => status('POST', '/auth/login', undefined, { username: 'S00005', password: 'guess' });
      const results = [];
      for (let i = 0; i < 11; i++) results.push(await guess());
      expect(results.slice(0, 10)).toEqual(Array(10).fill(401));
      expect(results[10]).toBe(429);
    });
  });

  it('lets each role reach only its own endpoints', async () => {
    const settings = settingsSchema.parse({});
    const table: [string, string, unknown, Record<string, number>][] = [
      ['GET', '/me/session', undefined, { none: 401, student: 200, staff: 403, admin: 403 }],
      ['GET', '/waitlist/me', undefined, { none: 401, student: 200, staff: 403, admin: 403 }],
      ['GET', '/admin/attention', undefined, { none: 401, student: 403, staff: 200, admin: 200 }],
      ['GET', '/admin/settings', undefined, { none: 401, student: 403, staff: 200, admin: 200 }],
      ['PUT', '/admin/settings', settings, { none: 401, student: 403, staff: 403, admin: 200 }],
      ['GET', '/seats/summary', undefined, { none: 200, student: 200, staff: 200, admin: 200 }],
    ];
    for (const [method, path, body, expected] of table) {
      for (const [role, code] of Object.entries(expected)) {
        const token = role === 'none' ? undefined : tokens[role as keyof typeof tokens];
        expect(`${role} ${method} ${path} ${await status(method, path, token, body)}`).toBe(
          `${role} ${method} ${path} ${code}`,
        );
      }
    }
    expect(await status('GET', '/me/session', `${tokens.student}x`)).toBe(401);
  });

  it('never shows who is sitting where on public endpoints', async () => {
    await library.tap(1);
    const text = JSON.stringify([await library.get('/seats/summary'), await library.get('/seats?level=1')]);
    expect(text).toContain('occupied');
    expect(text).not.toMatch(/S00001|Student 1/);
  });

  describe('extending', () => {
    it('adds an hour while nobody is waiting, up to closing time', async () => {
      await library.tap(1);
      const extend = async () => (await library.request('POST', '/me/extend', { token: tokens.student })).json();
      expect(await library.get('/me/session', tokens.student)).toMatchObject({
        extension: { until: '2026-03-02T14:00:00.000Z' },
      });
      expect(await extend()).toMatchObject({ expectedEndAt: '2026-03-02T14:00:00.000Z' });
      expect(await extend()).toMatchObject({ expectedEndAt: '2026-03-02T14:30:00.000Z' }); // 8 PM
      expect(await extend()).toMatchObject({ statusCode: 409, message: 'Your session already lasts until closing time' });
    });

    it('is refused while anyone is waiting or has an offer', async () => {
      for (const n of [1, 2, 3]) await library.tap(n);
      expect(await library.get('/me/session', tokens.student)).toMatchObject({
        extension: { refusal: 'waitlist_not_empty' },
      });
      expect(await status('POST', '/me/extend', tokens.student)).toBe(409);
      await library.tap(2, { type: 'exit' }); // now offered to student 3
      expect(await status('POST', '/me/extend', tokens.student)).toBe(409);
      expect((await library.tap(3, { gate: 'SOFA-1' })).outcome).toBe('claimed');
      expect(await status('POST', '/me/extend', tokens.student)).toBe(200);
    });

    it('is refused without a seat', async () => {
      expect(await status('POST', '/me/extend', tokens.student)).toBe(409);
    });
  });

  it('saves preferences and uses them at the next entry', async () => {
    const save = (preferredLevel: number | null, preferredZone: string | null) =>
      status('PUT', '/me/preferences', tokens.student, { preferredLevel, preferredZone });
    expect(await save(9, null)).toBe(409);
    expect(await save(1, 'a')).toBe(400);
    expect(await save(2, 'A')).toBe(200);
    expect(await library.get('/me/preferences', tokens.student)).toEqual({ preferredLevel: 2, preferredZone: 'A' });
    expect(seatOf(await library.tap(1))).toBe('L2-A-001');
  });

  it('treats a ground floor, level 0, like any other level', async () => {
    const tower = await TestLibrary.open({ layout: { levels: [0, 1], zones: ['A'], seatsPerZone: 2 }, students: 2 });
    try {
      expect(seatOf(await tower.tap(2))).toBe('L0-A-001'); // so level 1 is the emptiest now
      const body = { preferredLevel: 0, preferredZone: null };
      expect((await tower.request('PUT', '/me/preferences', { token: await tower.signIn(1), body })).status).toBe(200);
      expect(seatOf(await tower.tap(1))).toBe('L0-A-002');
    } finally {
      await tower.close();
    }
  });

  describe('blocking seats', () => {
    it('takes a free seat out of use and offers it to the queue when it returns', async () => {
      const id = await seatId('L1-A-001');
      expect(await status('POST', `/admin/seats/${id}/block`, tokens.staff)).toBe(204);
      expect(seatOf(await library.tap(1))).toBe('L2-A-001');
      expect((await library.tap(2)).outcome).toBe('waitlisted');

      expect(await status('POST', `/admin/seats/${id}/unblock`, tokens.staff)).toBe(204);
      expect(seatOf(await library.tap(2, { gate: 'SOFA-1' }))).toBe('L1-A-001');
    });

    it('is refused while a student is using the seat', async () => {
      await library.tap(1);
      const id = await seatId('L1-A-001');
      expect(await status('POST', `/admin/seats/${id}/block`, tokens.staff)).toBe(409);
      expect(await library.get(`/admin/seats/${id}`, tokens.staff)).toMatchObject({
        status: 'occupied',
        session: { student: { studentNo: 'S00001' } },
      });
      expect(await status('POST', '/admin/seats/9999/block', tokens.staff)).toBe(404);
    });
  });

  describe('settings', () => {
    const defaults = settingsSchema.parse({});
    const put = (body: unknown) => status('PUT', '/admin/settings', tokens.admin, body);

    it('starts with the agreed values', () => {
      expect(defaults).toMatchObject({
        sessionMinutes: 240,
        breakMinutes: 20,
        offerMinutes: 10,
        duplicateTapSeconds: 5,
        jobSeconds: 30,
        opensAt: '08:00',
        closesAt: '20:00',
        examClosesAt: '22:00',
      });
    });

    it('stores only what differs from the defaults, and applies it to the next tap', async () => {
      expect(await put({ ...defaults, sessionMinutes: 30 })).toBe(200);
      expect(await library.prisma.setting.findMany({ select: { key: true } })).toEqual([{ key: 'sessionMinutes' }]);
      expect(await library.tap(1)).toMatchObject({ session: { expectedEndAt: '2026-03-02T09:30:00.000Z' } });
      expect(await put(defaults)).toBe(200);
      expect(await library.prisma.setting.count()).toBe(0);
    });

    it.each([
      ['a length of zero', { sessionMinutes: 0 }],
      ['closing before opening', { closesAt: '07:00' }],
      ['a time that does not exist', { closesAt: '25:00' }],
      ['an exam period that ends before it starts', { examPeriods: [{ from: '2026-05-10', to: '2026-05-01' }] }],
      ['a misspelled setting', { sesionMinutes: 60 }],
    ])('refuses %s', async (_name, change) => {
      expect(await put({ ...defaults, ...change })).toBe(400);
    });
  });
});
