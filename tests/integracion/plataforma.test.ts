import type { FastifyInstance } from 'fastify';
import type Redis from 'ioredis';
import type { Pool } from 'pg';
import { crearAppPruebas, crearPoolPruebas, crearRedisPruebas } from '../ayudantes/entorno';

describe('plataforma', () => {
  let pool: Pool;
  let redis: Redis;
  let app: FastifyInstance;

  beforeAll(async () => {
    pool = crearPoolPruebas();
    redis = crearRedisPruebas();
    app = await crearAppPruebas(pool, redis);
  });

  afterAll(async () => {
    await app?.close();
    await pool.end();
    redis.disconnect();
  });

  it('publica la especificacion OpenAPI con las rutas del catalogo', async () => {
    const respuesta = await app.inject({ method: 'GET', url: '/api/v1/openapi.json' });
    expect(respuesta.statusCode).toBe(200);
    expect(respuesta.json().paths).toHaveProperty(['/api/v1/eventos']);
  });

  it('responde 404 en espanol para una ruta inexistente', async () => {
    const respuesta = await app.inject({ method: 'GET', url: '/api/v1/no-existe' });
    expect(respuesta.statusCode).toBe(404);
    expect(respuesta.json()).toEqual({ error: 'Recurso no encontrado' });
  });

  it('responde 400 sin detalles internos ante un JSON mal formado', async () => {
    const respuesta = await app.inject({
      method: 'POST',
      url: '/api/v1/sesiones',
      headers: { 'content-type': 'application/json' },
      payload: '{"correo":',
    });
    expect(respuesta.statusCode).toBe(400);
    expect(respuesta.json()).toEqual({ error: 'Solicitud no valida' });
  });

  it('sirve la pagina principal', async () => {
    const respuesta = await app.inject({ method: 'GET', url: '/' });
    expect(respuesta.statusCode).toBe(200);
    expect(respuesta.headers['content-type']).toContain('text/html');
  });
});
