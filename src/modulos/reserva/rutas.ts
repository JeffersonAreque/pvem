import type { FastifyInstance, FastifyRequest } from 'fastify';
import { ErrorAplicacion } from '../../compartido/errores';
import { exigirUsuario } from '../administracion/autenticacion';
import { verificarTurno } from '../espera/turno';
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

export const CABECERA_TURNO = 'x-turno';

// RNF-11: sin un turno vigente de la sala de espera, a nombre del comprador y del mismo
// evento, no se llega a la reserva. El intento queda registrado (TC_SEG_001).
function exigirTurno(
  solicitud: FastifyRequest,
  secreto: string,
  eventoId: string,
  compradorId: string,
) {
  const token = solicitud.headers[CABECERA_TURNO];
  const datos = typeof token === 'string' ? verificarTurno(secreto, token, eventoId) : null;
  if (datos === null || datos.compradorId !== compradorId) {
    solicitud.log.warn({ eventoId, motivo: 'reserva sin turno valido' }, 'acceso rechazado');
    throw new ErrorAplicacion(403, 'Debe ingresar por la sala de espera');
  }
}

export async function rutasReserva(
  app: FastifyInstance,
  opciones: { secreto: string },
): Promise<void> {
  const etiquetas = ['reservas'];
  app.post<{ Body: CuerpoReserva }>(
    '/api/v1/reservas',
    { schema: { tags: etiquetas, body: CUERPO_RESERVA } },
    async (solicitud, respuesta) => {
      const usuario = await exigirUsuario(solicitud, 'comprador');
      exigirTurno(solicitud, opciones.secreto, solicitud.body.eventoId, usuario.id);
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
