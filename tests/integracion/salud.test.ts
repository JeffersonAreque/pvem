import type { FastifyInstance } from 'fastify';
import { construirApp } from '../../src/app';

describe('GET /api/v1/salud', () => {
  let app: FastifyInstance;

  beforeAll(async () => {
    app = await construirApp();
  });

  afterAll(async () => {
    await app.close();
  });

  it('responde que el servicio esta activo', async () => {
    const respuesta = await app.inject({ method: 'GET', url: '/api/v1/salud' });
    expect(respuesta.statusCode).toBe(200);
    expect(respuesta.json()).toEqual({ estado: 'ok' });
  });
});
