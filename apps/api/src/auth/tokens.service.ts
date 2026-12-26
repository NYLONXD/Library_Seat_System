import { Inject, Injectable } from '@nestjs/common';
import { jwtVerify, SignJWT } from 'jose';
import { z } from 'zod';
import { ENV, type Env } from '../config/env.js';

const userSchema = z.object({
  /** Our student id for students, or the university's staff id. */
  id: z.string(),
  name: z.string(),
  role: z.enum(['student', 'staff', 'admin']),
});

export type User = z.infer<typeof userSchema>;

/** Students stay signed in on their own phones. Staff may share a computer. */
const LIFETIME = { student: '30d', staff: '12h', admin: '12h' } as const;

@Injectable()
export class TokensService {
  private readonly key: Uint8Array;

  constructor(@Inject(ENV) env: Env) {
    this.key = new TextEncoder().encode(env.JWT_SECRET);
  }

  issue({ id, name, role }: User): Promise<string> {
    return new SignJWT({ name, role })
      .setProtectedHeader({ alg: 'HS256' })
      .setSubject(id)
      .setIssuedAt()
      .setExpirationTime(LIFETIME[role])
      .sign(this.key);
  }

  /** Returns the user, or null if the token is missing, altered or out of date. */
  async read(token: string | undefined): Promise<User | null> {
    if (!token) return null;
    try {
      const { payload } = await jwtVerify(token, this.key, { algorithms: ['HS256'] });
      return userSchema.parse({ id: payload.sub, name: payload.name, role: payload.role });
    } catch {
      return null;
    }
  }
}
