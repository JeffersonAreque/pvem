import type { FastifyInstance } from 'fastify';

async function verificar(prueba: () => Promise<unknown>): Promise<'ok' | 'caido'> {
  try {
    await prueba();
    return 'ok';
  } catch {
    return 'caido';
  }
}

export async function rutasSalud(app: FastifyInstance): Promise<void> {
  app.get('/api/v1/salud', async (_solicitud, respuesta) => {
    const postgres = await verificar(() => app.bd.query('SELECT 1'));
    const redis = await verificar(() => app.redis.ping());
    const estado = postgres === 'ok' && redis === 'ok' ? 'ok' : 'degradado';
    return respuesta.code(estado === 'ok' ? 200 : 503).send({ estado, postgres, redis });
  });
}
