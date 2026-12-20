import path from 'node:path';
import cookie from '@fastify/cookie';
import estaticos from '@fastify/static';
import swagger from '@fastify/swagger';
import Fastify, { type FastifyInstance } from 'fastify';
import type Redis from 'ioredis';
import type { Pool } from 'pg';
import { registrarManejoErrores } from './compartido/errores';
import { rutasSalud } from './compartido/salud';
import { registrarSeguridad } from './compartido/seguridad';
import { rutasAdministracion } from './modulos/administracion/rutas';
import { rutasCatalogo } from './modulos/catalogo/rutas';
import { rutasEspera } from './modulos/espera/rutas';
import type { ClienteProcesador } from './modulos/pago/clienteProcesador';
import { rutasPago } from './modulos/pago/rutas';
import type { PublicadorCompras } from './modulos/registro/publicador';
import { rutasRegistro } from './modulos/registro/rutas';
import { rutasReserva } from './modulos/reserva/rutas';

export interface Dependencias {
  bd: Pool;
  redis: Redis;
  secretoSesion: string;
  procesador: ClienteProcesador;
  publicador: PublicadorCompras;
  cupoSalaEspera?: number;
  // Detras de un proxy o WAF la IP del cliente llega en X-Forwarded-For; solo se confia en
  // la cabecera cuando la conexion viene de estas direcciones
  confiarProxy?: string | false;
  proteccionCsrf?: boolean;
}

const CUPO_POR_DEFECTO = 1000;

declare module 'fastify' {
  interface FastifyInstance {
    bd: Pool;
    redis: Redis;
  }
}

async function registrarDocumentacion(app: FastifyInstance): Promise<void> {
  await app.register(swagger, {
    openapi: { info: { title: 'API PVEM', version: '1.0.1' } },
  });
  // Especificacion que usa ZAP para el escaneo de la API
  app.get('/api/v1/openapi.json', { schema: { hide: true } }, async () => app.swagger());
}

export async function construirApp(dependencias: Dependencias): Promise<FastifyInstance> {
  const app = Fastify({
    logger: process.env.NODE_ENV === 'test' ? false : { level: 'info' },
    trustProxy: dependencias.confiarProxy ?? false,
  });
  app.decorate('bd', dependencias.bd);
  app.decorate('redis', dependencias.redis);
  registrarManejoErrores(app);
  await app.register(cookie, { secret: dependencias.secretoSesion });
  await registrarSeguridad(app, { csrf: dependencias.proteccionCsrf ?? true });
  await registrarDocumentacion(app);
  await app.register(estaticos, { root: path.resolve(__dirname, '..', 'publico') });
  await app.register(rutasSalud);
  await app.register(rutasCatalogo);
  await app.register(rutasAdministracion);
  await app.register(rutasEspera, {
    secreto: dependencias.secretoSesion,
    cupo: dependencias.cupoSalaEspera ?? CUPO_POR_DEFECTO,
  });
  await app.register(rutasReserva, { secreto: dependencias.secretoSesion });
  const { bd, redis, procesador, publicador } = dependencias;
  await app.register(rutasPago, { bd, redis, procesador, publicador });
  await app.register(rutasRegistro);
  return app;
}
