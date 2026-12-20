import type { FastifyInstance } from 'fastify';
import type Redis from 'ioredis';
import type { Pool } from 'pg';
import { sembrarDatos } from '../../src/compartido/semillas';
import { construirApp } from '../../src/app';
import { claveAdmitidos, DURACION_TURNO_MS } from '../../src/modulos/espera/servicio';
import { verificarTurno } from '../../src/modulos/espera/turno';
import {
  crearPoolPruebas,
  crearRedisPruebas,
  reiniciarBaseDatos,
  SECRETO_PRUEBAS,
} from '../ayudantes/entorno';
import { crearComprador, iniciarSesion } from '../ayudantes/sesion';

const CLAVE = 'clave-comprador-prueba';

describe('sala de espera (ESP)', () => {
  let pool: Pool;
  let redis: Redis;
  let app: FastifyInstance;
  let eventoId: string;
  const cookies: string[] = [];

  function entrar(cookie: string, metodo: 'POST' | 'GET' = 'POST') {
    return app.inject({
      method: metodo,
      url: `/api/v1/eventos/${eventoId}/cola`,
      headers: { cookie },
    });
  }

  beforeAll(async () => {
    pool = crearPoolPruebas();
    redis = crearRedisPruebas();
    await reiniciarBaseDatos(pool);
    await redis.flushdb();
    await sembrarDatos(pool, { administrador: 'a', comprador: CLAVE });
    // Cupo de 2 para ver la cola con pocos compradores
    app = await construirApp({
      bd: pool,
      redis,
      secretoSesion: SECRETO_PRUEBAS,
      cupoSalaEspera: 2,
    });
    const { rows } = await pool.query<{ id: string }>('SELECT id::text FROM eventos LIMIT 1');
    eventoId = rows[0].id;
    for (let i = 1; i <= 3; i += 1) {
      await crearComprador(pool, `fila${i}@pvem.pe`, CLAVE);
      cookies.push(await iniciarSesion(app, `fila${i}@pvem.pe`, CLAVE));
    }
  });

  afterAll(async () => {
    await app?.close();
    await pool.end();
    redis.disconnect();
  });

  it('exige una sesion de comprador para entrar a la cola', async () => {
    const respuesta = await app.inject({ method: 'POST', url: `/api/v1/eventos/${eventoId}/cola` });
    expect(respuesta.statusCode).toBe(401);
  });

  it('admite a los primeros compradores hasta el cupo y les entrega un turno firmado', async () => {
    const primero = await entrar(cookies[0]);
    expect(primero.statusCode).toBe(201);
    const estado = primero.json();
    expect(estado).toMatchObject({ enCola: true, admitido: true, posicion: 0 });
    expect(estado.actualizarEnSeg).toBeLessThanOrEqual(30);
    expect(verificarTurno(SECRETO_PRUEBAS, estado.turno, eventoId)).not.toBeNull();
    expect((await entrar(cookies[1])).json().admitido).toBe(true);
  });

  it('deja en espera al comprador que excede el cupo y le muestra su posicion', async () => {
    const tercero = (await entrar(cookies[2])).json();
    expect(tercero).toMatchObject({ enCola: true, admitido: false, posicion: 1 });
    expect(tercero.turno).toBeUndefined();
  });

  it('conserva la posicion si el comprador vuelve a entrar', async () => {
    expect((await entrar(cookies[2])).json().posicion).toBe(1);
  });

  it('admite al siguiente cuando vence el turno de uno de los admitidos', async () => {
    const usuario = (
      await app.inject({
        method: 'GET',
        url: '/api/v1/sesiones/actual',
        headers: { cookie: cookies[0] },
      })
    ).json().usuario;
    await redis.zadd(claveAdmitidos(eventoId), Date.now() - DURACION_TURNO_MS - 1, usuario.id);
    const tercero = (await entrar(cookies[2], 'GET')).json();
    expect(tercero.admitido).toBe(true);
  });

  it('informa que el comprador no esta en la cola si nunca entro o su turno vencio', async () => {
    const estado = (await entrar(cookies[0], 'GET')).json();
    expect(estado).toMatchObject({ enCola: false, admitido: false, posicion: null });
  });

  it('responde 404 si el evento no existe', async () => {
    const respuesta = await app.inject({
      method: 'POST',
      url: '/api/v1/eventos/999999/cola',
      headers: { cookie: cookies[0] },
    });
    expect(respuesta.statusCode).toBe(404);
  });
});
