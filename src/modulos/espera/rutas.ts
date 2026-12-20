import type { FastifyInstance } from 'fastify';
import { exigirUsuario } from '../administracion/autenticacion';
import { obtenerEventoPublicado } from '../catalogo/servicio';
import { consultarCola, entrarCola, type OpcionesCola } from './servicio';

const PARAMS_EVENTO = {
  type: 'object',
  required: ['eventoId'],
  properties: { eventoId: { type: 'string', pattern: '^[0-9]{1,18}$' } },
} as const;

interface ParamsEvento {
  eventoId: string;
}

export async function rutasEspera(app: FastifyInstance, opciones: OpcionesCola): Promise<void> {
  const schema = { tags: ['sala de espera'], params: PARAMS_EVENTO };
  app.post<{ Params: ParamsEvento }>(
    '/api/v1/eventos/:eventoId/cola',
    { schema },
    async (solicitud, respuesta) => {
      const usuario = await exigirUsuario(solicitud, 'comprador');
      const { eventoId } = solicitud.params;
      await obtenerEventoPublicado(app.bd, app.redis, eventoId);
      await entrarCola(app.redis, eventoId, usuario.id);
      const estado = await consultarCola(app.redis, opciones, eventoId, usuario.id);
      return respuesta.code(201).send(estado);
    },
  );
  app.get<{ Params: ParamsEvento }>(
    '/api/v1/eventos/:eventoId/cola',
    { schema },
    async (solicitud) => {
      const usuario = await exigirUsuario(solicitud, 'comprador');
      return consultarCola(app.redis, opciones, solicitud.params.eventoId, usuario.id);
    },
  );
}
