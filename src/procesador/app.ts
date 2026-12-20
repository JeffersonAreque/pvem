// Procesador de pagos simulado (sandbox). Corre como servicio aparte, igual que un
// procesador real: la plataforma solo conoce su API, su token y su clave de idempotencia.
import { randomBytes } from 'node:crypto';
import { setTimeout as esperar } from 'node:timers/promises';
import Fastify, { type FastifyInstance } from 'fastify';

export type ModoProcesador = 'normal' | 'caido';

export interface OpcionesProcesador {
  latenciaMs: number;
  modo: ModoProcesador;
}

export interface RespuestaCobro {
  cobroId: string;
  estado: 'aprobado' | 'rechazado';
  token: string | null;
  ultimosDigitos: string;
  motivo?: string;
}

interface Tarjeta {
  numero: string;
  vencimiento: string;
  cvv: string;
}

const CUERPO_COBRO = {
  type: 'object',
  required: ['montoCentimos', 'tarjeta'],
  properties: {
    montoCentimos: { type: 'integer', minimum: 1 },
    tarjeta: {
      type: 'object',
      required: ['numero', 'vencimiento', 'cvv'],
      properties: {
        numero: { type: 'string', pattern: '^[0-9]{13,19}$' },
        vencimiento: { type: 'string', pattern: '^(0[1-9]|1[0-2])/[0-9]{2}$' },
        cvv: { type: 'string', pattern: '^[0-9]{3,4}$' },
      },
    },
  },
} as const;

const CABECERAS_COBRO = {
  type: 'object',
  required: ['idempotency-key'],
  properties: { 'idempotency-key': { type: 'string', minLength: 8, maxLength: 64 } },
} as const;

export function cumpleLuhn(numero: string): boolean {
  let suma = 0;
  for (let i = 0; i < numero.length; i += 1) {
    let digito = Number(numero[numero.length - 1 - i]);
    if (i % 2 === 1) {
      digito *= 2;
      if (digito > 9) digito -= 9;
    }
    suma += digito;
  }
  return suma % 10 === 0;
}

// Tarjetas de prueba: las que terminan en 0002 se rechazan por fondos insuficientes
export function decidirCobro(tarjeta: Tarjeta): RespuestaCobro {
  const base = { cobroId: `cob_${randomBytes(8).toString('hex')}`, token: null };
  const ultimosDigitos = tarjeta.numero.slice(-4);
  if (!cumpleLuhn(tarjeta.numero)) {
    return { ...base, estado: 'rechazado', ultimosDigitos, motivo: 'Tarjeta no valida' };
  }
  if (tarjeta.numero.endsWith('0002')) {
    return { ...base, estado: 'rechazado', ultimosDigitos, motivo: 'Fondos insuficientes' };
  }
  const token = `tok_${randomBytes(12).toString('hex')}`;
  return { ...base, estado: 'aprobado', token, ultimosDigitos };
}

function rutaCobros(app: FastifyInstance, estado: OpcionesProcesador): void {
  const cobros = new Map<string, RespuestaCobro>();
  app.post<{ Body: { montoCentimos: number; tarjeta: Tarjeta } }>(
    '/v1/cobros',
    { schema: { body: CUERPO_COBRO, headers: CABECERAS_COBRO } },
    async (solicitud, respuesta) => {
      if (estado.modo === 'caido') {
        return respuesta.code(503).send({ error: 'Procesador no disponible' });
      }
      await esperar(estado.latenciaMs);
      const clave = String(solicitud.headers['idempotency-key']);
      // La misma clave devuelve el mismo resultado: nunca hay un segundo cobro
      const previo = cobros.get(clave);
      if (previo !== undefined) {
        return previo;
      }
      const resultado = decidirCobro(solicitud.body.tarjeta);
      cobros.set(clave, resultado);
      return resultado;
    },
  );
}

function rutaControl(app: FastifyInstance, estado: OpcionesProcesador): void {
  app.put<{ Body: Partial<OpcionesProcesador> }>(
    '/v1/control',
    {
      schema: {
        body: {
          type: 'object',
          additionalProperties: false,
          properties: {
            modo: { type: 'string', enum: ['normal', 'caido'] },
            latenciaMs: { type: 'integer', minimum: 0, maximum: 60000 },
          },
        },
      },
    },
    async (solicitud) => Object.assign(estado, solicitud.body),
  );
}

export function construirProcesador(opciones: OpcionesProcesador): FastifyInstance {
  // Sin registro de solicitudes: el cuerpo trae datos de tarjeta (RNF-16)
  const app = Fastify({ logger: false });
  const estado = { ...opciones };
  app.get('/v1/salud', async () => ({ estado: 'ok', modo: estado.modo }));
  rutaCobros(app, estado);
  rutaControl(app, estado);
  return app;
}
