import { randomUUID } from 'node:crypto';
import type { FastifyInstance } from 'fastify';
import type Redis from 'ioredis';
import type { Consumer, Producer } from 'kafkajs';
import type { Pool } from 'pg';
import { asegurarTopico, crearKafka, crearProductor } from '../../src/compartido/kafka';
import { sembrarDatos } from '../../src/compartido/semillas';
import { claveAdmitidos } from '../../src/modulos/espera/servicio';
import { crearClienteProcesador } from '../../src/modulos/pago/clienteProcesador';
import { iniciarConsumidor } from '../../src/modulos/registro/consumidor';
import { crearPublicadorKafka } from '../../src/modulos/registro/publicador';
import { registrarCompra } from '../../src/modulos/registro/servicio';
import { claveReserva } from '../../src/modulos/reserva/servicio';
import {
  crearAppPruebas,
  crearPoolPruebas,
  crearRedisPruebas,
  KAFKA_PRUEBAS,
  reiniciarBaseDatos,
} from '../ayudantes/entorno';
import { butacasDeOccidente, pagar, reservar } from '../ayudantes/compra';
import { levantarProcesador, type ProcesadorPruebas } from '../ayudantes/procesador';
import { crearComprador, iniciarSesion } from '../ayudantes/sesion';

const CLAVE = 'clave-comprador-prueba';
const EVENTO = 'Clásico del Sur: Melgar contra Cienciano';

async function esperarHasta(condicion: () => Promise<boolean>, limiteMs = 20000): Promise<void> {
  const fin = Date.now() + limiteMs;
  while (!(await condicion())) {
    if (Date.now() > fin) throw new Error('La condicion no se cumplio a tiempo');
    await new Promise((resolver) => setTimeout(resolver, 200));
  }
}

describe('registro y emision (REG)', () => {
  let pool: Pool;
  let redis: Redis;
  let app: FastifyInstance;
  let procesador: ProcesadorPruebas;
  let productor: Producer;
  let consumidor: Consumer;
  let butacas: { eventoId: string; butacaId: string }[];
  let eventoId: string;

  async function comprador(nombre: string) {
    const id = await crearComprador(pool, `${nombre}@pvem.pe`, CLAVE);
    return { id, cookie: await iniciarSesion(app, `${nombre}@pvem.pe`, CLAVE) };
  }

  async function pagoAprobado(compradorId: string, butacasPago: string[]): Promise<string> {
    const { rows } = await pool.query<{ id: string }>(
      `INSERT INTO pagos (clave_idempotencia, comprador_id, evento_id, butacas, monto_centimos, estado)
       VALUES ($1, $2, $3, $4::bigint[], 25000, 'aprobado') RETURNING id::text`,
      [randomUUID(), compradorId, eventoId, butacasPago],
    );
    return rows[0].id;
  }

  beforeAll(async () => {
    pool = crearPoolPruebas();
    redis = crearRedisPruebas();
    await reiniciarBaseDatos(pool);
    await redis.flushdb();
    await sembrarDatos(pool, { administrador: 'a', comprador: CLAVE });
    const kafka = crearKafka(KAFKA_PRUEBAS, 'pvem-pruebas-registro');
    await asegurarTopico(kafka);
    productor = await crearProductor(kafka);
    procesador = await levantarProcesador();
    app = await crearAppPruebas(pool, redis, {
      procesador: crearClienteProcesador(procesador.url),
      publicador: crearPublicadorKafka(productor),
    });
    // Grupo propio por corrida: no consume mensajes de corridas anteriores ya confirmados
    consumidor = await iniciarConsumidor({
      kafka,
      bd: pool,
      redis,
      log: app.log,
      grupo: `registro-${randomUUID()}`,
    });
    butacas = await butacasDeOccidente(pool, EVENTO, 6);
    eventoId = butacas[0].eventoId;
  }, 60000);

  afterAll(async () => {
    await consumidor?.disconnect();
    await productor?.disconnect();
    await app?.close();
    await procesador?.app.close();
    await pool.end();
    redis.disconnect();
  });

  it('del pago aprobado a la entrada emitida pasando por Kafka', async () => {
    const { id, cookie } = await comprador('carla');
    await redis.zadd(claveAdmitidos(eventoId), Date.now(), id);
    await reservar(app, cookie, eventoId, butacas[0].butacaId);
    const pago = (await pagar(app, cookie, eventoId, randomUUID())).json();
    await esperarHasta(async () => {
      const consulta = await app.inject({
        method: 'GET',
        url: `/api/v1/pagos/${pago.pagoId}`,
        headers: { cookie },
      });
      return consulta.json().estado === 'confirmado';
    });
    const entradas = (
      await app.inject({ method: 'GET', url: '/api/v1/entradas', headers: { cookie } })
    ).json();
    expect(entradas).toHaveLength(1);
    expect(entradas[0]).toMatchObject({ zona: 'Occidente', butaca: 'A-1' });
    // La reserva temporal y el lugar en la sala de espera se liberan
    expect(await redis.get(claveReserva(eventoId, butacas[0].butacaId))).toBeNull();
    expect(await redis.zscore(claveAdmitidos(eventoId), id)).toBeNull();
    const mapa = await app.inject({ method: 'GET', url: `/api/v1/eventos/${eventoId}` });
    expect(
      mapa.json().zonas.find((z: { nombre: string }) => z.nombre === 'Occidente')
        .butacasDisponibles,
    ).toBe(199);
  }, 30000);

  it('entrega el codigo QR de la entrada solo a su comprador', async () => {
    const { cookie } = await comprador('qr');
    const carla = await iniciarSesion(app, 'carla@pvem.pe', CLAVE);
    const [entrada] = (
      await app.inject({ method: 'GET', url: '/api/v1/entradas', headers: { cookie: carla } })
    ).json();
    const qr = await app.inject({
      method: 'GET',
      url: `/api/v1/entradas/${entrada.entradaId}/qr`,
      headers: { cookie: carla },
    });
    expect(qr.headers['content-type']).toContain('image/svg+xml');
    expect(qr.body).toContain('<svg');
    const ajeno = await app.inject({
      method: 'GET',
      url: `/api/v1/entradas/${entrada.entradaId}/qr`,
      headers: { cookie },
    });
    expect(ajeno.statusCode).toBe(404);
  });

  it('ignora un mensaje repetido del mismo pago', async () => {
    const { id } = await comprador('repetido');
    const pagoId = await pagoAprobado(id, [butacas[1].butacaId]);
    const compra = { pagoId, eventoId, compradorId: id, butacas: [butacas[1].butacaId] };
    expect(await registrarCompra(pool, redis, compra)).toBe('confirmado');
    expect(await registrarCompra(pool, redis, compra)).toBe('omitido');
  });

  it('la restriccion UNIQUE impide vender dos veces la misma butaca y marca el pago en conflicto', async () => {
    const primero = await comprador('primero');
    const segundo = await comprador('segundo');
    const butaca = butacas[2].butacaId;
    const pagoUno = await pagoAprobado(primero.id, [butaca]);
    const pagoDos = await pagoAprobado(segundo.id, [butaca, butacas[3].butacaId]);
    expect(
      await registrarCompra(pool, redis, {
        pagoId: pagoUno,
        eventoId,
        compradorId: primero.id,
        butacas: [butaca],
      }),
    ).toBe('confirmado');
    expect(
      await registrarCompra(pool, redis, {
        pagoId: pagoDos,
        eventoId,
        compradorId: segundo.id,
        butacas: [butaca, butacas[3].butacaId],
      }),
    ).toBe('conflicto');
    const { rows } = await pool.query('SELECT estado FROM pagos WHERE id = $1', [pagoDos]);
    expect(rows[0].estado).toBe('conflicto');
    // La transaccion se deshace completa: tampoco queda la otra butaca del pago
    const otra = await pool.query('SELECT 1 FROM entradas WHERE butaca_id = $1', [
      butacas[3].butacaId,
    ]);
    expect(otra.rowCount).toBe(0);
  });

  it('una butaca con entrada emitida ya no se puede reservar y figura como vendida', async () => {
    const { cookie } = await comprador('tarde');
    const respuesta = await reservar(app, cookie, eventoId, butacas[2].butacaId);
    expect(respuesta.statusCode).toBe(409);
    const zona = await pool.query<{ id: string }>(
      'SELECT zona_id::text AS id FROM butacas WHERE id = $1',
      [butacas[2].butacaId],
    );
    const mapa = (
      await app.inject({
        method: 'GET',
        url: `/api/v1/eventos/${eventoId}/zonas/${zona.rows[0].id}/butacas`,
      })
    ).json();
    expect(mapa.find((b: { id: string }) => b.id === butacas[2].butacaId).estado).toBe('vendida');
  });

  it('propaga errores que no son de unicidad', async () => {
    await expect(
      registrarCompra(pool, redis, {
        pagoId: 'no-numerico',
        eventoId,
        compradorId: '1',
        butacas: [],
      }),
    ).rejects.toThrow();
  });
});
