import type { FastifyInstance } from 'fastify';
import { exigirUsuario } from '../administracion/autenticacion';
import { listarReservas, reservarButaca } from './servicio';

const ID = { type: 'string', pattern: '^[0-9]{1,18}$' } as const;

const CUERPO_RESERVA = {
  type: 'object',
  required: ['eventoId', 'butacaId'],
  additionalProperties: false,
  properties: { eventoId: ID, butacaId: ID },
} as const;

const CONSULTA_RESERVAS = {
  type: 'object',
  required: ['eventoId'],
  properties: { eventoId: ID },
} as const;

interface CuerpoReserva {
  eventoId: string;
  butacaId: string;
}

// En v0.2.0 la reserva no exige el turno de la sala de espera (RNF-11): lo verifica
// TC_SEG_001 y se corrige en v0.3.0
export async function rutasReserva(app: FastifyInstance): Promise<void> {
  const etiquetas = ['reservas'];
  app.post<{ Body: CuerpoReserva }>(
    '/api/v1/reservas',
    { schema: { tags: etiquetas, body: CUERPO_RESERVA } },
    async (solicitud, respuesta) => {
      const usuario = await exigirUsuario(solicitud, 'comprador');
      const reserva = await reservarButaca(app.bd, app.redis, {
        ...solicitud.body,
        compradorId: usuario.id,
      });
      return respuesta.code(201).send(reserva);
    },
  );
  app.get<{ Querystring: { eventoId: string } }>(
    '/api/v1/reservas',
    { schema: { tags: etiquetas, querystring: CONSULTA_RESERVAS } },
    async (solicitud) => {
      const usuario = await exigirUsuario(solicitud, 'comprador');
      return listarReservas(app.bd, app.redis, solicitud.query.eventoId, usuario.id);
    },
  );
}
