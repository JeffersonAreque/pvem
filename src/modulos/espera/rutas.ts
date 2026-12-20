import rateLimit from '@fastify/rate-limit';
import type { FastifyInstance } from 'fastify';
import { ErrorAplicacion } from '../../compartido/errores';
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

// Proteccion basica contra bots: solicitudes a la sala de espera por IP y por minuto.
// Un comprador consulta su posicion cada 10 s; 30 por minuto deja margen para recargas.
export const LIMITE_COLA_POR_MINUTO = 30;

function registrarLimite(app: FastifyInstance) {
  return app.register(rateLimit, {
    global: false,
    redis: app.redis,
    nameSpace: 'limite-cola:',
    errorResponseBuilder: (_solicitud, contexto) =>
      new ErrorAplicacion(
        429,
        `Demasiadas solicitudes; intente de nuevo en ${Math.ceil(contexto.ttl / 1000)} s`,
      ),
  });
}

export async function rutasEspera(app: FastifyInstance, opciones: OpcionesCola): Promise<void> {
  await registrarLimite(app);
  const limite = { rateLimit: { max: LIMITE_COLA_POR_MINUTO, timeWindow: '1 minute' } };
  const schema = { tags: ['sala de espera'], params: PARAMS_EVENTO };
  app.post<{ Params: ParamsEvento }>(
    '/api/v1/eventos/:eventoId/cola',
    { schema, config: limite },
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
    { schema, config: limite },
    async (solicitud) => {
      const usuario = await exigirUsuario(solicitud, 'comprador');
      return consultarCola(app.redis, opciones, solicitud.params.eventoId, usuario.id);
    },
  );
}
