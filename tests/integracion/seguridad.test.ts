import type { FastifyInstance, LightMyRequestResponse } from 'fastify';
import type Redis from 'ioredis';
import type { Pool } from 'pg';
import { sembrarDatos } from '../../src/compartido/semillas';
import { claveAdmitidos } from '../../src/modulos/espera/servicio';
import { LIMITE_COLA_POR_MINUTO } from '../../src/modulos/espera/rutas';
import { butacasDeOccidente } from '../ayudantes/compra';
import {
  crearAppPruebas,
  crearPoolPruebas,
  crearRedisPruebas,
  reiniciarBaseDatos,
} from '../ayudantes/entorno';
import { crearComprador } from '../ayudantes/sesion';
import { turnoPara } from '../ayudantes/turno';

const CLAVE = 'clave-comprador-prueba';
const EVENTO = 'Festival Rock Andino 2027';

interface Navegador {
  cookies: Record<string, string>;
  token: string;
}

function cabeceraCookies(navegador: Navegador): string {
  return Object.entries(navegador.cookies)
    .map(([nombre, valor]) => `${nombre}=${valor}`)
    .join('; ');
}

function guardarCookies(navegador: Navegador, respuesta: LightMyRequestResponse): void {
  for (const cookie of respuesta.cookies) {
    navegador.cookies[cookie.name] = cookie.value;
  }
}

describe('seguridad de la plataforma (CS-PRE-03, RNF-11)', () => {
  let pool: Pool;
  let redis: Redis;
  let app: FastifyInstance;
  let eventoId: string;
  let butacas: { butacaId: string }[];

  // Repite lo que hace el navegador: pide el token y lo envia con su cookie
  async function nuevoNavegador(): Promise<Navegador> {
    const navegador: Navegador = { cookies: {}, token: '' };
    const respuesta = await app.inject({ method: 'GET', url: '/api/v1/csrf' });
    guardarCookies(navegador, respuesta);
    navegador.token = respuesta.json().token;
    return navegador;
  }

  async function enviar(
    navegador: Navegador,
    solicitud: { method: 'POST' | 'DELETE'; url: string; payload?: object },
    extra: Record<string, string> = {},
  ) {
    const respuesta = await app.inject({
      ...solicitud,
      headers: { cookie: cabeceraCookies(navegador), 'x-csrf-token': navegador.token, ...extra },
    });
    guardarCookies(navegador, respuesta);
    return respuesta;
  }

  async function compradorConSesion(correo: string): Promise<Navegador> {
    await crearComprador(pool, correo, CLAVE);
    const navegador = await nuevoNavegador();
    const sesion = await enviar(navegador, {
      method: 'POST',
      url: '/api/v1/sesiones',
      payload: { correo, clave: CLAVE },
    });
    expect(sesion.statusCode).toBe(200);
    return navegador;
  }

  beforeAll(async () => {
    pool = crearPoolPruebas();
    redis = crearRedisPruebas();
    await reiniciarBaseDatos(pool);
    await redis.flushdb();
    await sembrarDatos(pool, { administrador: 'a', comprador: CLAVE });
    app = await crearAppPruebas(pool, redis, {
      proteccionCsrf: true,
      cupoSalaEspera: 3,
      // app.inject conecta desde 127.0.0.1, que hace de proxy en esta suite
      confiarProxy: '127.0.0.1',
    });
    butacas = await butacasDeOccidente(pool, EVENTO, 3);
    eventoId = (butacas[0] as { eventoId: string; butacaId: string }).eventoId;
  });

  afterAll(async () => {
    await app?.close();
    await pool.end();
    redis.disconnect();
  });

  describe('cabeceras y cookies', () => {
    it('envia CSP, X-Frame-Options y X-Content-Type-Options en paginas y en la API', async () => {
      for (const url of ['/', '/api/v1/eventos']) {
        const { headers } = await app.inject({ method: 'GET', url });
        expect(headers['content-security-policy']).toContain("default-src 'self'");
        expect(headers['content-security-policy']).toContain("frame-ancestors 'none'");
        expect(headers['x-frame-options']).toBe('DENY');
        expect(headers['x-content-type-options']).toBe('nosniff');
      }
    });

    it('marca la cookie de sesion como HttpOnly y SameSite estricto', async () => {
      const navegador = await compradorConSesion('cookies@pvem.pe');
      const respuesta = await enviar(navegador, {
        method: 'POST',
        url: '/api/v1/sesiones',
        payload: { correo: 'cookies@pvem.pe', clave: CLAVE },
      });
      const sesion = respuesta.cookies.find((c) => c.name === 'pvem_sesion');
      expect(sesion).toMatchObject({ httpOnly: true, sameSite: 'Strict', path: '/' });
    });
  });

  describe('proteccion CSRF', () => {
    it('rechaza una solicitud que modifica datos sin token', async () => {
      const respuesta = await app.inject({
        method: 'POST',
        url: '/api/v1/sesiones',
        payload: { correo: 'comprador@pvem.pe', clave: CLAVE },
      });
      expect(respuesta.statusCode).toBe(403);
    });

    it('rechaza un token que no corresponde a la cookie del navegador', async () => {
      const victima = await nuevoNavegador();
      const atacante = await nuevoNavegador();
      const respuesta = await enviar(
        { cookies: victima.cookies, token: atacante.token },
        { method: 'POST', url: '/api/v1/sesiones', payload: { correo: 'x@pvem.pe', clave: 'x' } },
      );
      expect(respuesta.statusCode).toBe(403);
    });

    it('acepta la solicitud con el token y su cookie', async () => {
      const navegador = await nuevoNavegador();
      const respuesta = await enviar(navegador, {
        method: 'POST',
        url: '/api/v1/sesiones',
        payload: { correo: 'comprador@pvem.pe', clave: CLAVE },
      });
      expect(respuesta.statusCode).toBe(200);
    });
  });

  describe('turno obligatorio para reservar (RNF-11)', () => {
    let comprador: Navegador;
    let cookieComprador: string;

    beforeAll(async () => {
      comprador = await compradorConSesion('turno@pvem.pe');
      cookieComprador = cabeceraCookies(comprador);
    });

    function reservar(extra: Record<string, string> = {}, butaca = butacas[0].butacaId) {
      return enviar(
        comprador,
        { method: 'POST', url: '/api/v1/reservas', payload: { eventoId, butacaId: butaca } },
        extra,
      );
    }

    it('TC_SEG_001: rechaza con 403 la reserva por enlace directo, sin turno', async () => {
      const respuesta = await reservar();
      expect(respuesta.statusCode).toBe(403);
      expect(respuesta.json().error).toMatch(/sala de espera/);
    });

    it('rechaza un turno alterado, de otro comprador o de otro evento', async () => {
      const propio = await turnoPara(app, cookieComprador, eventoId);
      const [carga, firma] = propio.split('.');
      const alterado = `${carga}.${firma.slice(0, -2)}xx`;
      const otro = await compradorConSesion('otro-turno@pvem.pe');
      const ajeno = await turnoPara(app, cabeceraCookies(otro), eventoId);
      const otroEvento = await turnoPara(app, cookieComprador, String(Number(eventoId) + 1));
      for (const turno of [alterado, ajeno, otroEvento, 'basura']) {
        expect((await reservar({ 'x-turno': turno })).statusCode).toBe(403);
      }
    });

    it('acepta la reserva con el turno que entrega la sala de espera', async () => {
      const cola = await enviar(comprador, {
        method: 'POST',
        url: `/api/v1/eventos/${eventoId}/cola`,
      });
      expect(cola.json().admitido).toBe(true);
      const respuesta = await reservar({ 'x-turno': cola.json().turno }, butacas[1].butacaId);
      expect(respuesta.statusCode).toBe(201);
    });
  });

  describe('sala de espera', () => {
    it('DEF-2026-0006: el cupo no se supera con compradores que consultan a la vez', async () => {
      await redis.del(claveAdmitidos(eventoId));
      const compradores = await Promise.all(
        Array.from({ length: 12 }, (_v, i) => compradorConSesion(`cupo${i}@pvem.pe`)),
      );
      const url = `/api/v1/eventos/${eventoId}/cola`;
      await Promise.all(
        compradores.map((c, i) =>
          enviar(c, { method: 'POST', url }, { 'x-forwarded-for': `10.1.0.${i}` }),
        ),
      );
      await Promise.all(
        compradores.map((c, i) =>
          app.inject({
            method: 'GET',
            url,
            headers: { cookie: cabeceraCookies(c), 'x-forwarded-for': `10.1.0.${i}` },
          }),
        ),
      );
      expect(await redis.zcard(claveAdmitidos(eventoId))).toBe(3);
    });

    it('limita las solicitudes a la cola por IP y responde 429', async () => {
      const navegador = await compradorConSesion('bot@pvem.pe');
      const url = `/api/v1/eventos/${eventoId}/cola`;
      const codigos: number[] = [];
      for (let i = 0; i <= LIMITE_COLA_POR_MINUTO; i += 1) {
        const respuesta = await app.inject({
          method: 'GET',
          url,
          headers: { cookie: cabeceraCookies(navegador), 'x-forwarded-for': '10.9.9.9' },
        });
        codigos.push(respuesta.statusCode);
      }
      expect(codigos.slice(0, LIMITE_COLA_POR_MINUTO).every((c) => c === 200)).toBe(true);
      expect(codigos[LIMITE_COLA_POR_MINUTO]).toBe(429);
      // Otro cliente no queda afectado por el limite del primero
      const otro = await app.inject({
        method: 'GET',
        url,
        headers: { cookie: cabeceraCookies(navegador), 'x-forwarded-for': '10.9.9.10' },
      });
      expect(otro.statusCode).toBe(200);
    });

    it('sin proxy de confianza ignora X-Forwarded-For y no se puede evadir el limite', async () => {
      const directa = await crearAppPruebas(pool, redis, { cupoSalaEspera: 3 });
      try {
        await redis.del(...(await redis.keys('limite-cola:*')));
        const cookie = cabeceraCookies(await compradorConSesion('directo@pvem.pe'));
        const url = `/api/v1/eventos/${eventoId}/cola`;
        const codigos: number[] = [];
        for (let i = 0; i <= LIMITE_COLA_POR_MINUTO; i += 1) {
          // Cada solicitud dice venir de una IP distinta
          const respuesta = await directa.inject({
            method: 'GET',
            url,
            headers: { cookie, 'x-forwarded-for': `10.7.0.${i}` },
          });
          codigos.push(respuesta.statusCode);
        }
        expect(codigos[LIMITE_COLA_POR_MINUTO]).toBe(429);
      } finally {
        await directa.close();
      }
    });
  });
});
