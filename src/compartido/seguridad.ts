import csrf from '@fastify/csrf-protection';
import helmet from '@fastify/helmet';
import type { CookieSerializeOptions } from '@fastify/cookie';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';

const METODOS_SEGUROS = new Set(['GET', 'HEAD', 'OPTIONS']);

// SameSite estricto y HttpOnly siempre; Secure en produccion (CS-PRE-03, ZAP 10010 y 10054)
export function opcionesCookie(): CookieSerializeOptions {
  return {
    path: '/',
    httpOnly: true,
    sameSite: 'strict',
    secure: process.env.NODE_ENV === 'production',
    signed: true,
  };
}

async function registrarCabeceras(app: FastifyInstance): Promise<void> {
  // CSP, X-Frame-Options y X-Content-Type-Options en todas las respuestas (ZAP 10038,
  // 10020 y 10021). Sin upgrade-insecure-requests: el TLS lo termina el proxy de produccion.
  await app.register(helmet, {
    contentSecurityPolicy: {
      useDefaults: false,
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: ["'self'"],
        styleSrc: ["'self'"],
        imgSrc: ["'self'", 'data:'],
        connectSrc: ["'self'"],
        objectSrc: ["'none'"],
        baseUri: ["'self'"],
        formAction: ["'self'"],
        frameAncestors: ["'none'"],
      },
    },
    frameguard: { action: 'deny' },
  });
}

// Patron de doble envio: el secreto viaja en una cookie y el token en la cabecera x-csrf-token
async function registrarCsrf(app: FastifyInstance): Promise<void> {
  await app.register(csrf, { cookieKey: 'pvem_csrf', cookieOpts: opcionesCookie() });
  app.addHook('onRequest', (solicitud: FastifyRequest, respuesta: FastifyReply, listo) => {
    if (METODOS_SEGUROS.has(solicitud.method) || !solicitud.url.startsWith('/api/')) {
      listo();
      return;
    }
    app.csrfProtection(solicitud, respuesta, listo);
  });
  app.get('/api/v1/csrf', { schema: { tags: ['seguridad'] } }, async (_solicitud, respuesta) => ({
    token: respuesta.generateCsrf(),
  }));
}

// Las pruebas de integracion de cada modulo usan el cliente de pruebas sin CSRF, como el de
// otros frameworks; la proteccion se prueba en tests/integracion/seguridad.test.ts y en E2E
export async function registrarSeguridad(
  app: FastifyInstance,
  opciones: { csrf: boolean },
): Promise<void> {
  await registrarCabeceras(app);
  if (opciones.csrf) {
    await registrarCsrf(app);
  }
}
