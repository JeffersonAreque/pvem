import type { FastifyInstance } from 'fastify';
import type Redis from 'ioredis';
import type { Pool } from 'pg';
import { sembrarDatos } from '../../src/compartido/semillas';
import {
  crearAppPruebas,
  crearPoolPruebas,
  crearRedisPruebas,
  reiniciarBaseDatos,
} from '../ayudantes/entorno';

const CLAVES = { administrador: 'clave-admin-prueba', comprador: 'clave-comprador-prueba' };

const EVENTO_NUEVO = {
  nombre: 'Gran Final del Voley Playa',
  recinto: 'Coliseo Gran Chimu',
  ciudad: 'Trujillo',
  fechaEvento: '2027-06-12T19:00:00-05:00',
  maxButacasComprador: 4,
  zonas: [
    { nombre: 'Occidente', precioCentimos: 15000, cantidadFilas: 3, butacasPorFila: 10 },
    { nombre: 'Sur', precioCentimos: 6000, cantidadFilas: 2, butacasPorFila: 5 },
  ],
};

describe('administracion (ADM)', () => {
  let pool: Pool;
  let redis: Redis;
  let app: FastifyInstance;

  async function iniciar(correo: string, clave: string): Promise<string> {
    const respuesta = await app.inject({
      method: 'POST',
      url: '/api/v1/sesiones',
      payload: { correo, clave },
    });
    const cookie = respuesta.cookies.find((c) => c.name === 'pvem_sesion');
    return `pvem_sesion=${cookie?.value}`;
  }

  beforeAll(async () => {
    pool = crearPoolPruebas();
    redis = crearRedisPruebas();
    await reiniciarBaseDatos(pool);
    await redis.flushdb();
    await sembrarDatos(pool, CLAVES);
    app = await crearAppPruebas(pool, redis);
  });

  afterAll(async () => {
    await app?.close();
    await pool.end();
    redis.disconnect();
  });

  describe('sesiones', () => {
    it('inicia sesion con credenciales validas y entrega una cookie HttpOnly firmada', async () => {
      const respuesta = await app.inject({
        method: 'POST',
        url: '/api/v1/sesiones',
        payload: { correo: 'admin@pvem.pe', clave: CLAVES.administrador },
      });
      expect(respuesta.statusCode).toBe(200);
      expect(respuesta.json().usuario).toMatchObject({ rol: 'administrador' });
      const cookie = respuesta.cookies.find((c) => c.name === 'pvem_sesion');
      expect(cookie?.httpOnly).toBe(true);
      expect(respuesta.json().usuario).not.toHaveProperty('hashClave');
    });

    it('responde el mismo mensaje con clave incorrecta o correo inexistente', async () => {
      const mala = await app.inject({
        method: 'POST',
        url: '/api/v1/sesiones',
        payload: { correo: 'admin@pvem.pe', clave: 'incorrecta' },
      });
      const inexistente = await app.inject({
        method: 'POST',
        url: '/api/v1/sesiones',
        payload: { correo: 'nadie@pvem.pe', clave: 'incorrecta' },
      });
      expect(mala.statusCode).toBe(401);
      expect(inexistente.statusCode).toBe(401);
      expect(mala.json()).toEqual(inexistente.json());
    });

    it('consulta y cierra la sesion actual', async () => {
      const cookie = await iniciar('comprador@pvem.pe', CLAVES.comprador);
      const actual = await app.inject({
        method: 'GET',
        url: '/api/v1/sesiones/actual',
        headers: { cookie },
      });
      expect(actual.json().usuario).toMatchObject({ rol: 'comprador' });
      const cierre = await app.inject({
        method: 'DELETE',
        url: '/api/v1/sesiones/actual',
        headers: { cookie },
      });
      expect(cierre.statusCode).toBe(204);
      const despues = await app.inject({
        method: 'GET',
        url: '/api/v1/sesiones/actual',
        headers: { cookie },
      });
      expect(despues.statusCode).toBe(401);
    });

    it('rechaza una cookie alterada', async () => {
      const respuesta = await app.inject({
        method: 'GET',
        url: '/api/v1/sesiones/actual',
        headers: { cookie: 'pvem_sesion=token-falso.firma-falsa' },
      });
      expect(respuesta.statusCode).toBe(401);
    });
  });

  describe('eventos', () => {
    it('exige sesion (401) y rol de administrador (403)', async () => {
      const sinSesion = await app.inject({ method: 'GET', url: '/api/v1/administracion/eventos' });
      expect(sinSesion.statusCode).toBe(401);
      const cookie = await iniciar('comprador@pvem.pe', CLAVES.comprador);
      const comprador = await app.inject({
        method: 'GET',
        url: '/api/v1/administracion/eventos',
        headers: { cookie },
      });
      expect(comprador.statusCode).toBe(403);
    });

    it('crea un evento en borrador con sus zonas, aforo y butacas', async () => {
      const cookie = await iniciar('admin@pvem.pe', CLAVES.administrador);
      const respuesta = await app.inject({
        method: 'POST',
        url: '/api/v1/administracion/eventos',
        headers: { cookie },
        payload: EVENTO_NUEVO,
      });
      expect(respuesta.statusCode).toBe(201);
      const evento = respuesta.json();
      expect(evento.estado).toBe('borrador');
      expect(evento.zonas).toEqual([
        expect.objectContaining({ nombre: 'Occidente', aforo: 30, precioCentimos: 15000 }),
        expect.objectContaining({ nombre: 'Sur', aforo: 10 }),
      ]);
      const repetido = await app.inject({
        method: 'POST',
        url: '/api/v1/administracion/eventos',
        headers: { cookie },
        payload: EVENTO_NUEVO,
      });
      expect(repetido.statusCode).toBe(409);
    });

    it('rechaza precios con decimales y zonas repetidas', async () => {
      const cookie = await iniciar('admin@pvem.pe', CLAVES.administrador);
      const decimales = await app.inject({
        method: 'POST',
        url: '/api/v1/administracion/eventos',
        headers: { cookie },
        payload: {
          ...EVENTO_NUEVO,
          nombre: 'Otro evento',
          zonas: [{ ...EVENTO_NUEVO.zonas[0], precioCentimos: 150.5 }],
        },
      });
      expect(decimales.statusCode).toBe(400);
      const repetidas = await app.inject({
        method: 'POST',
        url: '/api/v1/administracion/eventos',
        headers: { cookie },
        payload: {
          ...EVENTO_NUEVO,
          nombre: 'Otro evento',
          zonas: [EVENTO_NUEVO.zonas[0], EVENTO_NUEVO.zonas[0]],
        },
      });
      expect(repetidas.statusCode).toBe(400);
    });

    it('publica un evento y lo hace visible en el catalogo', async () => {
      const cookie = await iniciar('admin@pvem.pe', CLAVES.administrador);
      const lista = await app.inject({
        method: 'GET',
        url: '/api/v1/administracion/eventos',
        headers: { cookie },
      });
      const borrador = lista.json().find((e: { estado: string }) => e.estado === 'borrador');
      await app.inject({ method: 'GET', url: `/api/v1/eventos/${borrador.id}` });
      const cambio = await app.inject({
        method: 'PATCH',
        url: `/api/v1/administracion/eventos/${borrador.id}`,
        headers: { cookie },
        payload: { estado: 'publicado', maxButacasComprador: 2 },
      });
      expect(cambio.json()).toMatchObject({ estado: 'publicado', maxButacasComprador: 2 });
      const publico = await app.inject({ method: 'GET', url: `/api/v1/eventos/${borrador.id}` });
      expect(publico.statusCode).toBe(200);
    });

    it('responde 404 al consultar o modificar un evento inexistente', async () => {
      const cookie = await iniciar('admin@pvem.pe', CLAVES.administrador);
      const consulta = await app.inject({
        method: 'GET',
        url: '/api/v1/administracion/eventos/999999',
        headers: { cookie },
      });
      const cambio = await app.inject({
        method: 'PATCH',
        url: '/api/v1/administracion/eventos/999999',
        headers: { cookie },
        payload: { estado: 'cerrado' },
      });
      expect(consulta.statusCode).toBe(404);
      expect(cambio.statusCode).toBe(404);
    });
  });
});
