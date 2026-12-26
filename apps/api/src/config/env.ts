import { existsSync } from 'node:fs';
import { z } from 'zod';

const isTimeZone = (name: string) => {
  try {
    new Intl.DateTimeFormat('en', { timeZone: name });
    return true;
  } catch {
    return false;
  }
};

const variables = z.object({
  DATABASE_URL: z.url({ protocol: /^postgres(ql)?$/ }),
  DATABASE_POOL_SIZE: z.coerce.number().int().min(1).max(90).default(20),
  PORT: z.coerce.number().int().min(1).max(65535).default(3000),
  /** Signs login tokens. Changing it signs everyone out. */
  JWT_SECRET: z.string().min(32, 'must be at least 32 characters'),
  LIBRARY_TIMEZONE: z.string().refine(isTimeZone, 'is not a known time zone').default('Asia/Kolkata'),
  /** Turns on demo students, demo gate keys and demo logins. Never use it with real students. */
  DEMO_MODE: z.stringbool().default(false),
  DEMO_PASSWORD: z.string().min(1).default('library'),
  DEMO_GATE_SECRET: z.string().min(1).default('local-development-only'),
  /** Runs the background job. Tests turn it off and run it by hand. */
  RUN_JOBS: z.stringbool().default(true),
});

const envSchema = variables.refine((env) => env.DEMO_MODE || !env.JWT_SECRET.includes('local-development-only'), {
  path: ['JWT_SECRET'],
  message: 'is the public example value, so anyone could sign in as an admin. Make your own with: openssl rand -hex 32',
});

export type Env = z.infer<typeof envSchema>;

/** Injection token for the validated environment. */
export const ENV = Symbol('ENV');

/** Reads .env if there is one, then fails at start-up if a variable is missing or wrong. */
export function loadEnv(): Env {
  if (existsSync('.env')) process.loadEnvFile('.env');
  const parsed = envSchema.safeParse(process.env);
  if (!parsed.success) {
    throw new Error(`Invalid environment:\n${z.prettifyError(parsed.error)}`);
  }
  return parsed.data;
}
