import type { FastifyInstance } from 'fastify';
import type Redis from 'ioredis';
import type { Pool } from 'pg';
import { EVENTOS_EJEMPLO, sembrarDatos } from '../../src/compartido/semillas';
import {
  crearAppPruebas,
  crearPoolPruebas,
  crearRedisPruebas,
  reiniciarBaseDatos,
} from '../ayudantes/entorno';

describe('catalogo (CAT)', () => {
  let pool: Pool;
  let redis: Redis;
  let app: FastifyInstance;
  let eventoId: string;

  beforeAll(async () => {
    pool = crearPoolPruebas();
    redis = crearRedisPruebas();
    await reiniciarBaseDatos(pool);
    await redis.flushdb();
    await sembrarDatos(pool, { administrador: 'a', comprador: 'c' });
    app = await crearAppPruebas(pool, redis);
    const { rows } = await pool.query<{ id: string }>('SELECT id::text FROM eventos LIMIT 1');
    eventoId = rows[0].id;
  });

  afterAll(async () => {
    await app?.close();
    await pool.end();
    redis.disconnect();
  });

  it('lista los eventos publicados con su precio desde', async () => {
    const respuesta = await app.inject({ method: 'GET', url: '/api/v1/eventos' });
    expect(respuesta.statusCode).toBe(200);
    const eventos = respuesta.json();
    expect(eventos).toHaveLength(EVENTOS_EJEMPLO.length);
    expect(eventos[0]).toMatchObject({ estado: 'publicado' });
    expect(Number.isInteger(eventos[0].precioDesdeCentimos)).toBe(true);
  });

  it('sirve la lista desde la cache de Redis en la segunda consulta', async () => {
    await redis.flushdb();
    await app.inject({ method: 'GET', url: '/api/v1/eventos' });
    expect(await redis.ttl('catalogo:eventos')).toBeGreaterThan(0);
    await pool.query(`UPDATE eventos SET nombre = 'Cambiado' WHERE id = $1`, [eventoId]);
    const respuesta = await app.inject({ method: 'GET', url: '/api/v1/eventos' });
    expect(respuesta.json().map((e: { nombre: string }) => e.nombre)).not.toContain('Cambiado');
  });

  it('muestra el detalle con las cuatro zonas y sus butacas disponibles', async () => {
    const respuesta = await app.inject({ method: 'GET', url: `/api/v1/eventos/${eventoId}` });
    expect(respuesta.statusCode).toBe(200);
    const evento = respuesta.json();
    expect(evento.zonas.map((z: { nombre: string }) => z.nombre)).toEqual(
      expect.arrayContaining(['Occidente', 'Oriente', 'Norte', 'Sur']),
    );
    expect(evento.zonas[0]).toMatchObject({ aforo: 200, butacasDisponibles: 200 });
  });

  it('lista las butacas de la zona Occidente, incluida la B-12', async () => {
    const detalle = await app.inject({ method: 'GET', url: `/api/v1/eventos/${eventoId}` });
    const occidente = detalle
      .json()
      .zonas.find((z: { nombre: string }) => z.nombre === 'Occidente');
    const respuesta = await app.inject({
      method: 'GET',
      url: `/api/v1/eventos/${eventoId}/zonas/${occidente.id}/butacas`,
    });
    expect(respuesta.statusCode).toBe(200);
    expect(respuesta.json()).toHaveLength(200);
    expect(respuesta.json()).toContainEqual(
      expect.objectContaining({ codigo: 'B-12', estado: 'disponible' }),
    );
  });

  it('responde 404 para un evento inexistente o una zona de otro evento', async () => {
    const evento = await app.inject({ method: 'GET', url: '/api/v1/eventos/999999' });
    expect(evento.statusCode).toBe(404);
    const zona = await app.inject({
      method: 'GET',
      url: `/api/v1/eventos/${eventoId}/zonas/999999/butacas`,
    });
    expect(zona.statusCode).toBe(404);
  });

  it('no muestra eventos en borrador', async () => {
    await pool.query(`UPDATE eventos SET estado = 'borrador' WHERE id = $1`, [eventoId]);
    await redis.flushdb();
    const respuesta = await app.inject({ method: 'GET', url: `/api/v1/eventos/${eventoId}` });
    expect(respuesta.statusCode).toBe(404);
  });

  it('rechaza con 400 un identificador que no es numerico', async () => {
    const respuesta = await app.inject({ method: 'GET', url: "/api/v1/eventos/1' OR '1'='1" });
    expect(respuesta.statusCode).toBe(400);
    expect(respuesta.json()).toEqual({ error: 'Datos de entrada no validos' });
  });
});
