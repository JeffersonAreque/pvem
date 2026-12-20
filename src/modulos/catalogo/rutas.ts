import type { FastifyInstance } from 'fastify';
import { listarButacasDeZona, listarEventosPublicados, obtenerEventoPublicado } from './servicio';

const ID = { type: 'string', pattern: '^[0-9]{1,18}$' } as const;
const PARAMS_EVENTO = {
  type: 'object',
  required: ['eventoId'],
  properties: { eventoId: ID },
} as const;
const PARAMS_ZONA = {
  type: 'object',
  required: ['eventoId', 'zonaId'],
  properties: { eventoId: ID, zonaId: ID },
} as const;

interface ParamsEvento {
  eventoId: string;
}
interface ParamsZona extends ParamsEvento {
  zonaId: string;
}

export async function rutasCatalogo(app: FastifyInstance): Promise<void> {
  const etiquetas = ['catalogo'];
  app.get('/api/v1/eventos', { schema: { tags: etiquetas } }, async () =>
    listarEventosPublicados(app.bd, app.redis),
  );
  app.get<{ Params: ParamsEvento }>(
    '/api/v1/eventos/:eventoId',
    { schema: { tags: etiquetas, params: PARAMS_EVENTO } },
    async (solicitud) => obtenerEventoPublicado(app.bd, app.redis, solicitud.params.eventoId),
  );
  app.get<{ Params: ParamsZona }>(
    '/api/v1/eventos/:eventoId/zonas/:zonaId/butacas',
    { schema: { tags: etiquetas, params: PARAMS_ZONA } },
    async (solicitud) =>
      listarButacasDeZona(app.bd, app.redis, solicitud.params.eventoId, solicitud.params.zonaId),
  );
}
