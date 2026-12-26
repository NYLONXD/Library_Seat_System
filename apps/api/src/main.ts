import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { AppModule } from './app.module.js';
import { ENV, type Env } from './config/env.js';

const app = await NestFactory.create<NestExpressApplication>(AppModule);
// Behind nginx, take the visitor's address from its header. Only private networks are trusted.
app.set('trust proxy', ['loopback', 'uniquelocal']);
app.enableShutdownHooks();
await app.listen(app.get<Env>(ENV).PORT);
