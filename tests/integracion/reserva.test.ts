import type { FastifyInstance } from 'fastify';
import type Redis from 'ioredis';
import type { Pool } from 'pg';
import { sembrarDatos } from '../../src/compartido/semillas';
import { claveReserva } from '../../src/modulos/reserva/servicio';
import {
  crearAppPruebas,
  crearPoolPruebas,
  crearRedisPruebas,
  reiniciarBaseDatos,
} from '../ayudantes/entorno';
import { crearComprador, iniciarSesion } from '../ayudantes/sesion';

const CLAVE = 'clave-comprador-prueba';

describe('reserva temporal (RES)', () => {
  let pool: Pool;
  let redis: Redis;
  let app: FastifyInstance;
  let eventoId: string;
  let zonaId: string;
  let butacas: { id: string; codigo: string }[];
  let ana: string;
  let beto: string;

  function reservar(cookie: string, butacaId: string, evento = eventoId) {
    return app.inject({
      method: 'POST',
      url: '/api/v1/reservas',
      headers: { cookie },
      payload: { eventoId: evento, butacaId },
    });
  }

  beforeAll(async () => {
    pool = crearPoolPruebas();
    redis = crearRedisPruebas();
    await reiniciarBaseDatos(pool);
    await redis.flushdb();
    await sembrarDatos(pool, { administrador: 'clave-admin', comprador: CLAVE });
    app = await crearAppPruebas(pool, redis);
    const { rows } = await pool.query<{ evento: string; zona: string }>(
      `SELECT e.id::text AS evento, z.id::text AS zona FROM eventos e
       JOIN zonas z ON z.evento_id = e.id
       WHERE e.nombre = 'Festival Rock Andino 2027' AND z.nombre = 'Occidente'`,
    );
    eventoId = rows[0].evento;
    zonaId = rows[0].zona;
    butacas = (
      await pool.query<{ id: string; codigo: string }>(
        `SELECT id::text, codigo FROM butacas WHERE zona_id = $1 ORDER BY fila, numero LIMIT 6`,
        [zonaId],
      )
    ).rows;
    await crearComprador(pool, 'ana@pvem.pe', CLAVE);
    await crearComprador(pool, 'beto@pvem.pe', CLAVE);
    ana = await iniciarSesion(app, 'ana@pvem.pe', CLAVE);
    beto = await iniciarSesion(app, 'beto@pvem.pe', CLAVE);
  });

  afterAll(async () => {
    await app?.close();
    await pool.end();
    redis.disconnect();
  });

  it('exige sesion de comprador', async () => {
    const sinSesion = await app.inject({
      method: 'POST',
      url: '/api/v1/reservas',
      payload: { eventoId, butacaId: butacas[0].id },
    });
    expect(sinSesion.statusCode).toBe(401);
    const admin = await iniciarSesion(app, 'admin@pvem.pe', 'clave-admin');
    expect((await reservar(admin, butacas[0].id)).statusCode).toBe(403);
  });

  it('reserva una butaca libre y devuelve su precio en centimos', async () => {
    const respuesta = await reservar(ana, butacas[0].id);
    expect(respuesta.statusCode).toBe(201);
    expect(respuesta.json()).toEqual({
      butacaId: butacas[0].id,
      codigo: butacas[0].codigo,
      zona: 'Occidente',
      precioCentimos: 25000,
    });
  });

  it('rechaza la misma butaca para otro comprador con "Butaca no disponible"', async () => {
    const respuesta = await reservar(beto, butacas[0].id);
    expect(respuesta.statusCode).toBe(409);
    expect(respuesta.json().error).toBe('Butaca no disponible');
  });

  it('muestra la butaca como reservada en el mapa del catalogo', async () => {
    const mapa = (
      await app.inject({
        method: 'GET',
        url: `/api/v1/eventos/${eventoId}/zonas/${zonaId}/butacas`,
      })
    ).json();
    expect(mapa.find((b: { id: string }) => b.id === butacas[0].id).estado).toBe('reservada');
    expect(mapa.find((b: { id: string }) => b.id === butacas[1].id).estado).toBe('disponible');
  });

  it('no deja retener mas butacas que el maximo del evento (RNF-10)', async () => {
    for (const butaca of butacas.slice(1, 4)) {
      expect((await reservar(ana, butaca.id)).statusCode).toBe(201);
    }
    const quinta = await reservar(ana, butacas[4].id);
    expect(quinta.statusCode).toBe(409);
    expect(quinta.json().error).toMatch(/maximo de butacas/);
  });

  it('lista las reservas del comprador con el total en centimos', async () => {
    const respuesta = await app.inject({
      method: 'GET',
      url: `/api/v1/reservas?eventoId=${eventoId}`,
      headers: { cookie: ana },
    });
    expect(respuesta.statusCode).toBe(200);
    const cuerpo = respuesta.json();
    expect(cuerpo.reservas).toHaveLength(4);
    expect(cuerpo.totalCentimos).toBe(4 * 25000);
  });

  it('descarta de la lista una reserva que ya no esta a nombre del comprador', async () => {
    await redis.set(claveReserva(eventoId, butacas[3].id), 'otro');
    const cuerpo = (
      await app.inject({
        method: 'GET',
        url: `/api/v1/reservas?eventoId=${eventoId}`,
        headers: { cookie: ana },
      })
    ).json();
    expect(cuerpo.reservas).toHaveLength(3);
  });

  it('devuelve una lista vacia si el comprador no tiene reservas', async () => {
    const cuerpo = (
      await app.inject({
        method: 'GET',
        url: `/api/v1/reservas?eventoId=${eventoId}`,
        headers: { cookie: beto },
      })
    ).json();
    expect(cuerpo).toEqual({ eventoId, reservas: [], totalCentimos: 0 });
  });

  it('responde 404 si la butaca no pertenece al evento', async () => {
    const otroEvento = (
      await pool.query<{ id: string }>(`SELECT id::text FROM eventos WHERE id <> $1 LIMIT 1`, [
        eventoId,
      ])
    ).rows[0].id;
    expect((await reservar(beto, butacas[5].id, otroEvento)).statusCode).toBe(404);
  });

  it('valida el cuerpo de la solicitud', async () => {
    const respuesta = await app.inject({
      method: 'POST',
      url: '/api/v1/reservas',
      headers: { cookie: beto },
      payload: { eventoId, butacaId: 'B-12' },
    });
    expect(respuesta.statusCode).toBe(400);
  });
});
