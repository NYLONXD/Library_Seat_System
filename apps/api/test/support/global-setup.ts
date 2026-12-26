import { randomBytes } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import pg from 'pg';
import type { TestProject } from 'vitest/node';
import { loadEnv } from '../../src/config/env.js';
import { databaseUrl, withClient } from './postgres.js';

declare module 'vitest' {
  interface ProvidedContext {
    serverUrl: string;
    /** Every database this run creates starts with this, and only those are dropped. */
    databasePrefix: string;
  }
}

const MIGRATIONS = 'prisma/migrations';

/** Applies the real migrations once to a template that each test file then copies. */
export async function setup(project: TestProject): Promise<() => Promise<void>> {
  const serverUrl = loadEnv().DATABASE_URL;
  const databasePrefix = `library_test_${randomBytes(4).toString('hex')}_`;
  const template = `${databasePrefix}template`;

  try {
    await withClient(serverUrl, (client) => client.query(`CREATE DATABASE ${template}`));
  } catch (error) {
    throw new Error('Tests need PostgreSQL. Start it with: npm run db:up', { cause: error });
  }

  const folders = readdirSync(MIGRATIONS, { withFileTypes: true }).filter((entry) => entry.isDirectory());
  await withClient(databaseUrl(serverUrl, template), async (client) => {
    for (const { name } of folders.sort((a, b) => a.name.localeCompare(b.name))) {
      await client.query(readFileSync(`${MIGRATIONS}/${name}/migration.sql`, 'utf8'));
    }
  });

  project.provide('serverUrl', serverUrl);
  project.provide('databasePrefix', databasePrefix);

  return () =>
    withClient(serverUrl, async (client) => {
      const { rows } = await client.query<{ datname: string }>(
        'SELECT datname FROM pg_database WHERE starts_with(datname, $1)',
        [databasePrefix],
      );
      for (const { datname } of rows) {
        await client.query(`DROP DATABASE ${pg.escapeIdentifier(datname)} WITH (FORCE)`);
      }
    });
}
