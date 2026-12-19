import type { FastifyInstance } from 'fastify';

export async function rutasSalud(app: FastifyInstance): Promise<void> {
  app.get('/api/v1/salud', async () => ({ estado: 'ok' }));
}
