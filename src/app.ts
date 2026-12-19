import Fastify, { type FastifyInstance } from 'fastify';
import type Redis from 'ioredis';
import type { Pool } from 'pg';
import { rutasSalud } from './compartido/salud';

export interface Dependencias {
  bd: Pool;
  redis: Redis;
}

declare module 'fastify' {
  interface FastifyInstance {
    bd: Pool;
    redis: Redis;
  }
}

export async function construirApp(dependencias: Dependencias): Promise<FastifyInstance> {
  const app = Fastify({
    logger: process.env.NODE_ENV === 'test' ? false : { level: 'info' },
  });
  app.decorate('bd', dependencias.bd);
  app.decorate('redis', dependencias.redis);
  await app.register(rutasSalud);
  return app;
}
