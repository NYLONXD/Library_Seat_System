import { z } from 'zod';

const schema = z.object({
  GATE_ID: z.string().min(1),
  GATE_KEY: z.string().min(1),
  SERVER_URL: z.url({ protocol: /^https?$/ }).transform((url) => new URL(url)),
  PORT: z.coerce.number().int().min(1).max(65_535).default(4100),
  HOST: z.string().min(1).default('127.0.0.1'),
  DATA_DIR: z.string().min(1).default('./data'),
});

export type Config = z.infer<typeof schema>;

export function loadConfig(): Config {
  try {
    process.loadEnvFile();
  } catch {
    // There is no .env file, so everything comes from the real environment.
  }
  const result = schema.safeParse(process.env);
  if (!result.success) throw new Error(`Check the settings of the gate agent:\n${z.prettifyError(result.error)}`);
  return result.data;
}
