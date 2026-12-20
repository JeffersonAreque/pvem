import { randomUUID } from 'node:crypto';
import type { FastifyInstance } from 'fastify';
import type Redis from 'ioredis';
import type { Pool } from 'pg';
import { sembrarDatos } from '../../src/compartido/semillas';
import { crearClienteProcesador } from '../../src/modulos/pago/clienteProcesador';
import type { CompraAprobada } from '../../src/modulos/registro/publicador';
import {
  crearAppPruebas,
  crearPoolPruebas,
  crearRedisPruebas,
  reiniciarBaseDatos,
} from '../ayudantes/entorno';
import {
  butacasDeOccidente,
  pagar,
  reservar,
  TARJETA_APROBADA,
  TARJETA_SIN_FONDOS,
} from '../ayudantes/compra';
import { levantarProcesador, type ProcesadorPruebas } from '../ayudantes/procesador';
import { crearComprador, iniciarSesion } from '../ayudantes/sesion';

const CLAVE = 'clave-comprador-prueba';
const EVENTO = 'Final de la Liga Nacional de Voleibol';

describe('pago (PAG)', () => {
  let pool: Pool;
  let redis: Redis;
  let app: FastifyInstance;
  let procesador: ProcesadorPruebas;
  const publicadas: CompraAprobada[] = [];
  let butacas: { eventoId: string; butacaId: string }[];
  let eventoId: string;
  const sesiones: Record<string, string> = {};

  async function nuevoComprador(nombre: string): Promise<string> {
    await crearComprador(pool, `${nombre}@pvem.pe`, CLAVE);
    sesiones[nombre] = await iniciarSesion(app, `${nombre}@pvem.pe`, CLAVE);
    return sesiones[nombre];
  }

  beforeAll(async () => {
    pool = crearPoolPruebas();
    redis = crearRedisPruebas();
    await reiniciarBaseDatos(pool);
    await redis.flushdb();
    await sembrarDatos(pool, { administrador: 'a', comprador: CLAVE });
    procesador = await levantarProcesador();
    app = await crearAppPruebas(pool, redis, {
      procesador: crearClienteProcesador(procesador.url, { tiempoLimiteMs: 300 }),
      publicador: { publicarCompra: async (compra) => void publicadas.push(compra) },
    });
    butacas = await butacasDeOccidente(pool, EVENTO, 10);
    eventoId = butacas[0].eventoId;
  });

  afterEach(() => procesador.controlar({ modo: 'normal', latenciaMs: 0 }));

  afterAll(async () => {
    await app?.close();
    await procesador?.app.close();
    await pool.end();
    redis.disconnect();
  });

  it('rechaza el pago si el comprador no tiene reservas', async () => {
    const cookie = await nuevoComprador('sinreservas');
    const respuesta = await pagar(app, cookie, eventoId, randomUUID());
    expect(respuesta.statusCode).toBe(409);
  });

  it('exige la clave de idempotencia y datos de tarjeta validos', async () => {
    const cookie = await nuevoComprador('validacion');
    const sinClave = await app.inject({
      method: 'POST',
      url: '/api/v1/pagos',
      headers: { cookie },
      payload: { eventoId, tarjeta: TARJETA_APROBADA },
    });
    expect(sinClave.statusCode).toBe(400);
    const tarjetaMala = await pagar(app, cookie, eventoId, randomUUID(), {
      ...TARJETA_APROBADA,
      numero: '4111-1111',
    });
    expect(tarjetaMala.statusCode).toBe(400);
  });

  it('cobra el total de las reservas y publica la compra aprobada', async () => {
    const cookie = await nuevoComprador('lucia');
    await reservar(app, cookie, eventoId, butacas[0].butacaId);
    await reservar(app, cookie, eventoId, butacas[1].butacaId);
    const respuesta = await pagar(app, cookie, eventoId, randomUUID());
    expect(respuesta.statusCode).toBe(201);
    const pago = respuesta.json();
    expect(pago).toMatchObject({
      estado: 'aprobado',
      montoCentimos: 24000,
      ultimosDigitos: '1111',
    });
    expect(publicadas.at(-1)).toEqual({
      pagoId: pago.pagoId,
      eventoId,
      compradorId: expect.any(String),
      butacas: expect.arrayContaining([butacas[0].butacaId, butacas[1].butacaId]),
    });
  });

  it('TC_PAG_001: doble clic en "Pagar" registra un solo pago y un solo cobro', async () => {
    const cookie = await nuevoComprador('doble');
    await reservar(app, cookie, eventoId, butacas[2].butacaId);
    const clave = randomUUID();
    const antes = publicadas.length;
    const [uno, dos] = await Promise.all([
      pagar(app, cookie, eventoId, clave),
      pagar(app, cookie, eventoId, clave),
    ]);
    expect(uno.json().pagoId).toBe(dos.json().pagoId);
    const { rows } = await pool.query(
      'SELECT count(*)::int AS n FROM pagos WHERE clave_idempotencia = $1',
      [clave],
    );
    expect(rows[0].n).toBe(1);
    const tercero = await pagar(app, cookie, eventoId, clave);
    expect(tercero.json().pagoId).toBe(uno.json().pagoId);
    // Cada respuesta aprobada vuelve a publicar; el registro descarta los repetidos por pagoId
    expect(new Set(publicadas.slice(antes).map((c) => c.pagoId)).size).toBe(1);
  });

  it('TC_PAG_002: si el procesador no responde, la reserva se mantiene y el reintento no cobra dos veces', async () => {
    const cookie = await nuevoComprador('lento');
    await reservar(app, cookie, eventoId, butacas[3].butacaId);
    await procesador.controlar({ latenciaMs: 1000 });
    const clave = randomUUID();
    const pendiente = await pagar(app, cookie, eventoId, clave);
    expect(pendiente.statusCode).toBe(202);
    expect(pendiente.json().estado).toBe('pendiente');
    const reservas = await app.inject({
      method: 'GET',
      url: `/api/v1/reservas?eventoId=${eventoId}`,
      headers: { cookie },
    });
    expect(reservas.json().reservas).toHaveLength(1);
    await procesador.controlar({ latenciaMs: 0 });
    const reintento = await pagar(app, cookie, eventoId, clave);
    expect(reintento.statusCode).toBe(201);
    expect(reintento.json().pagoId).toBe(pendiente.json().pagoId);
  });

  it('registra el rechazo del procesador sin publicar la compra', async () => {
    const cookie = await nuevoComprador('sinfondos');
    await reservar(app, cookie, eventoId, butacas[4].butacaId);
    const antes = publicadas.length;
    const respuesta = await pagar(app, cookie, eventoId, randomUUID(), TARJETA_SIN_FONDOS);
    expect(respuesta.statusCode).toBe(402);
    expect(respuesta.json().estado).toBe('rechazado');
    expect(publicadas).toHaveLength(antes);
  });

  it('no permite reutilizar la clave de pago de otro comprador', async () => {
    const dueno = await nuevoComprador('dueno');
    const intruso = await nuevoComprador('intruso');
    await reservar(app, dueno, eventoId, butacas[5].butacaId);
    const clave = randomUUID();
    await pagar(app, dueno, eventoId, clave);
    expect((await pagar(app, intruso, eventoId, clave)).statusCode).toBe(409);
  });

  it('consulta el estado del pago solo para su comprador', async () => {
    const cookie = await nuevoComprador('consulta');
    await reservar(app, cookie, eventoId, butacas[6].butacaId);
    const pago = (await pagar(app, cookie, eventoId, randomUUID())).json();
    const propio = await app.inject({
      method: 'GET',
      url: `/api/v1/pagos/${pago.pagoId}`,
      headers: { cookie },
    });
    expect(propio.json().estado).toBe('aprobado');
    const ajeno = await app.inject({
      method: 'GET',
      url: `/api/v1/pagos/${pago.pagoId}`,
      headers: { cookie: sesiones.lucia },
    });
    expect(ajeno.statusCode).toBe(404);
  });

  it('TC_SEG_003: no guarda numeros de tarjeta en la base de datos (RNF-16)', async () => {
    const { rows } = await pool.query<{ fila: string }>(
      'SELECT row_to_json(p)::text AS fila FROM pagos p',
    );
    expect(rows.length).toBeGreaterThan(0);
    for (const { fila } of rows) {
      expect(fila).not.toContain(TARJETA_APROBADA.numero);
      expect(fila).not.toContain(TARJETA_SIN_FONDOS.numero);
    }
  });
});
