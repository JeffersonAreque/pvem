import type { FastifyInstance } from 'fastify';
import { exigirUsuario } from '../administracion/autenticacion';
import type { DatosTarjeta } from './clienteProcesador';
import type { Pago } from './repositorio';
import { consultarPago, pagarReservas, type DependenciasPago } from './servicio';

const ID = { type: 'string', pattern: '^[0-9]{1,18}$' } as const;
const UUID = '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$';

const CUERPO_PAGO = {
  type: 'object',
  required: ['eventoId', 'tarjeta'],
  additionalProperties: false,
  properties: {
    eventoId: ID,
    tarjeta: {
      type: 'object',
      required: ['numero', 'vencimiento', 'cvv'],
      additionalProperties: false,
      properties: {
        numero: { type: 'string', pattern: '^[0-9]{13,19}$' },
        vencimiento: { type: 'string', pattern: '^(0[1-9]|1[0-2])/[0-9]{2}$' },
        cvv: { type: 'string', pattern: '^[0-9]{3,4}$' },
      },
    },
  },
} as const;

// RNF-08: toda solicitud de pago trae su clave de idempotencia
const CABECERAS_PAGO = {
  type: 'object',
  required: ['idempotency-key'],
  properties: { 'idempotency-key': { type: 'string', pattern: UUID } },
} as const;

const PARAMS_PAGO = {
  type: 'object',
  required: ['pagoId'],
  properties: { pagoId: ID },
} as const;

const CODIGO_POR_ESTADO: Record<Pago['estado'], number> = {
  pendiente: 202,
  aprobado: 201,
  confirmado: 201,
  rechazado: 402,
  conflicto: 409,
};

interface CuerpoPago {
  eventoId: string;
  tarjeta: DatosTarjeta;
}

export async function rutasPago(app: FastifyInstance, deps: DependenciasPago): Promise<void> {
  const etiquetas = ['pagos'];
  app.post<{ Body: CuerpoPago }>(
    '/api/v1/pagos',
    { schema: { tags: etiquetas, body: CUERPO_PAGO, headers: CABECERAS_PAGO } },
    async (solicitud, respuesta) => {
      const usuario = await exigirUsuario(solicitud, 'comprador');
      const pago = await pagarReservas(deps, {
        ...solicitud.body,
        clave: String(solicitud.headers['idempotency-key']).toLowerCase(),
        compradorId: usuario.id,
      });
      return respuesta.code(CODIGO_POR_ESTADO[pago.estado]).send(pago);
    },
  );
  app.get<{ Params: { pagoId: string } }>(
    '/api/v1/pagos/:pagoId',
    { schema: { tags: etiquetas, params: PARAMS_PAGO } },
    async (solicitud) => {
      const usuario = await exigirUsuario(solicitud, 'comprador');
      return consultarPago(app.bd, solicitud.params.pagoId, usuario.id);
    },
  );
}
