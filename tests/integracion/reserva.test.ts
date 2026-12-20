import type { FastifyInstance } from 'fastify';
import type Redis from 'ioredis';
import type { Pool } from 'pg';
import { sembrarDatos } from '../../src/compartido/semillas';
import {
  claveReserva,
  claveReservasComprador,
  TTL_RESERVA_SEG,
} from '../../src/modulos/reserva/servicio';
import {
  crearAppPruebas,
  crearPoolPruebas,
  crearRedisPruebas,
  reiniciarBaseDatos,
} from '../ayudantes/entorno';
import { crearComprador, iniciarSesion } from '../ayudantes/sesion';
import { turnoPara } from '../ayudantes/turno';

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

  async function reservar(cookie: string, butacaId: string, evento = eventoId) {
    return app.inject({
      method: 'POST',
      url: '/api/v1/reservas',
      headers: { cookie, 'x-turno': await turnoPara(app, cookie, evento) },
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
      headers: { cookie: beto, 'x-turno': await turnoPara(app, beto, eventoId) },
      payload: { eventoId, butacaId: 'B-12' },
    });
    expect(respuesta.statusCode).toBe(400);
  });

  describe('concurrencia y expiracion', () => {
    const SIMULTANEOS = 30;
    let otraZona: { id: string; codigo: string }[];
    const sesiones: string[] = [];

    beforeAll(async () => {
      otraZona = (
        await pool.query<{ id: string; codigo: string }>(
          `SELECT b.id::text, b.codigo FROM butacas b JOIN zonas z ON z.id = b.zona_id
           WHERE z.evento_id = $1 AND z.nombre = 'Oriente' ORDER BY b.fila, b.numero LIMIT 12`,
          [eventoId],
        )
      ).rows;
      for (let i = 0; i < SIMULTANEOS; i += 1) {
        await crearComprador(pool, `simultaneo${i}@pvem.pe`, CLAVE);
        sesiones.push(await iniciarSesion(app, `simultaneo${i}@pvem.pe`, CLAVE));
      }
    });

    it('TC_RES_001: solicitudes simultaneas por la misma butaca dejan una sola reserva', async () => {
      const respuestas = await Promise.all(
        sesiones.map((cookie) => reservar(cookie, otraZona[0].id)),
      );
      const codigos = respuestas.map((r) => r.statusCode);
      expect(codigos.filter((c) => c === 201)).toHaveLength(1);
      expect(codigos.filter((c) => c === 409)).toHaveLength(SIMULTANEOS - 1);
    });

    it('DEF-2026-0005: un comprador no supera el maximo aunque reserve en paralelo', async () => {
      const cookie = sesiones[1];
      const respuestas = await Promise.all(
        otraZona.slice(1, 11).map((butaca) => reservar(cookie, butaca.id)),
      );
      const exitosas = respuestas.filter((r) => r.statusCode === 201).length;
      expect(exitosas).toBeGreaterThan(0);
      expect(exitosas).toBeLessThanOrEqual(4);
      const usuario = (
        await app.inject({ method: 'GET', url: '/api/v1/sesiones/actual', headers: { cookie } })
      ).json().usuario;
      expect(await redis.scard(claveReservasComprador(eventoId, usuario.id))).toBe(exitosas);
    });

    it('TC_RES_002: la reserva expira a los 10 minutos y la butaca vuelve a estar libre', async () => {
      const butaca = otraZona[11];
      expect((await reservar(sesiones[2], butaca.id)).statusCode).toBe(201);
      const ttl = await redis.ttl(claveReserva(eventoId, butaca.id));
      expect(ttl).toBeGreaterThan(TTL_RESERVA_SEG - 5);
      expect(ttl).toBeLessThanOrEqual(TTL_RESERVA_SEG);
      // Se adelanta el vencimiento en lugar de esperar 10 minutos
      await redis.pexpire(claveReserva(eventoId, butaca.id), 1);
      await new Promise((resolver) => setTimeout(resolver, 20));
      expect((await reservar(sesiones[3], butaca.id)).statusCode).toBe(201);
      const lista = await app.inject({
        method: 'GET',
        url: `/api/v1/reservas?eventoId=${eventoId}`,
        headers: { cookie: sesiones[2] },
      });
      expect(lista.json().reservas).toHaveLength(0);
    });

    it('una reserva vencida no cuenta para el maximo del comprador', async () => {
      const cookie = sesiones[4];
      const libres = (
        await pool.query<{ id: string }>(
          `SELECT b.id::text FROM butacas b JOIN zonas z ON z.id = b.zona_id
           WHERE z.evento_id = $1 AND z.nombre = 'Norte' ORDER BY b.fila, b.numero LIMIT 5`,
          [eventoId],
        )
      ).rows;
      for (const butaca of libres.slice(0, 4)) {
        expect((await reservar(cookie, butaca.id)).statusCode).toBe(201);
      }
      await redis.del(claveReserva(eventoId, libres[0].id));
      expect((await reservar(cookie, libres[4].id)).statusCode).toBe(201);
    });
  });
});
