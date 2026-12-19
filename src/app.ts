import Fastify, { type FastifyInstance } from 'fastify';
import { rutasSalud } from './compartido/salud';

export async function construirApp(): Promise<FastifyInstance> {
  const app = Fastify({
    logger: process.env.NODE_ENV === 'test' ? false : { level: 'info' },
  });
  await app.register(rutasSalud);
  return app;
}
