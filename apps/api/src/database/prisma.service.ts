import { Inject, Injectable, type OnModuleDestroy } from '@nestjs/common';
import { PrismaPg } from '@prisma/adapter-pg';
import { ENV, type Env } from '../config/env.js';
import { type Prisma, PrismaClient } from '../generated/prisma/client.js';

/** The client inside an open transaction. Services that change data take one of these. */
export type Tx = Prisma.TransactionClient;

@Injectable()
export class PrismaService extends PrismaClient implements OnModuleDestroy {
  constructor(@Inject(ENV) env: Env) {
    super({
      adapter: new PrismaPg({
        connectionString: env.DATABASE_URL,
        max: env.DATABASE_POOL_SIZE,
      }),
      transactionOptions: {
        // Prisma's 2 s default would fail part of a rush of taps that only needs to queue.
        maxWait: 20_000,
        timeout: 10_000,
      },
    });
  }

  async onModuleDestroy(): Promise<void> {
    await this.$disconnect();
  }
}
