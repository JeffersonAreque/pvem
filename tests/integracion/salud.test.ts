import type { FastifyInstance } from 'fastify';
import type Redis from 'ioredis';
import type { Pool } from 'pg';
import { construirApp } from '../../src/app';
import { crearPoolPruebas, crearRedisPruebas } from '../ayudantes/entorno';

describe('GET /api/v1/salud', () => {
  let pool: Pool;
  let redis: Redis;

  beforeAll(() => {
    pool = crearPoolPruebas();
    redis = crearRedisPruebas();
  });

  afterAll(async () => {
    await pool.end();
    redis.disconnect();
  });

  it('responde ok cuando PostgreSQL y Redis estan disponibles', async () => {
    const app: FastifyInstance = await construirApp({ bd: pool, redis });
    const respuesta = await app.inject({ method: 'GET', url: '/api/v1/salud' });
    await app.close();
    expect(respuesta.statusCode).toBe(200);
    expect(respuesta.json()).toEqual({ estado: 'ok', postgres: 'ok', redis: 'ok' });
  });

  it('responde 503 si la base de datos no responde', async () => {
    const bdCaida = { query: () => Promise.reject(new Error('sin conexion')) } as unknown as Pool;
    const app = await construirApp({ bd: bdCaida, redis });
    const respuesta = await app.inject({ method: 'GET', url: '/api/v1/salud' });
    await app.close();
    expect(respuesta.statusCode).toBe(503);
    expect(respuesta.json()).toMatchObject({ estado: 'degradado', postgres: 'caido' });
  });
});
