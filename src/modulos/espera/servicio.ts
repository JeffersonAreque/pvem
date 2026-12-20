import type Redis from 'ioredis';
import { firmarTurno } from './turno';

// El turno dura mas que la reserva (10 min) para alcanzar a pagar
export const DURACION_TURNO_MS = 15 * 60 * 1000;
// RNF-12: la posicion se actualiza cada 30 s como maximo
export const ACTUALIZAR_CADA_SEG = 10;

export interface EstadoCola {
  enCola: boolean;
  admitido: boolean;
  posicion: number | null;
  actualizarEnSeg: number;
  turno?: string;
  turnoExpira?: number;
}

export interface OpcionesCola {
  secreto: string;
  cupo: number;
}

function claveEspera(eventoId: string): string {
  return `cola:${eventoId}`;
}

export function claveAdmitidos(eventoId: string): string {
  return `admitidos:${eventoId}`;
}

export async function entrarCola(redis: Redis, eventoId: string, compradorId: string) {
  const yaAdmitido = await redis.zscore(claveAdmitidos(eventoId), compradorId);
  if (yaAdmitido === null) {
    // NX conserva la hora de llegada si el comprador vuelve a pulsar el boton
    await redis.zadd(claveEspera(eventoId), 'NX', Date.now(), compradorId);
  }
}

// DEF-2026-0006: limpiar vencidos, contar el cupo y admitir en un solo paso atomico.
// Devuelve {1, admitidoEn}, {0, posicion} o {-1, 0} si el comprador no esta en la cola.
const SCRIPT_ADMISION = `
redis.call('ZREMRANGEBYSCORE', KEYS[2], '-inf', tonumber(ARGV[2]) - tonumber(ARGV[4]))
local admitido = redis.call('ZSCORE', KEYS[2], ARGV[1])
if admitido then return {1, admitido} end
local lugar = redis.call('ZRANK', KEYS[1], ARGV[1])
if not lugar then return {-1, '0'} end
local libres = tonumber(ARGV[3]) - redis.call('ZCARD', KEYS[2])
if lugar < libres then
  redis.call('ZREM', KEYS[1], ARGV[1])
  redis.call('ZADD', KEYS[2], ARGV[2], ARGV[1])
  return {1, ARGV[2]}
end
return {0, tostring(lugar - math.max(libres, 0) + 1)}`;

function estadoAdmitido(opciones: OpcionesCola, datos: { eventoId: string; compradorId: string }) {
  return (admitidoEn: number): EstadoCola => {
    const expira = admitidoEn + DURACION_TURNO_MS;
    return {
      enCola: true,
      admitido: true,
      posicion: 0,
      actualizarEnSeg: ACTUALIZAR_CADA_SEG,
      turno: firmarTurno(opciones.secreto, { ...datos, expira }),
      turnoExpira: expira,
    };
  };
}

export async function consultarCola(
  redis: Redis,
  opciones: OpcionesCola,
  eventoId: string,
  compradorId: string,
): Promise<EstadoCola> {
  const [codigo, valor] = (await redis.eval(
    SCRIPT_ADMISION,
    2,
    claveEspera(eventoId),
    claveAdmitidos(eventoId),
    compradorId,
    Date.now(),
    opciones.cupo,
    DURACION_TURNO_MS,
  )) as [number, string];
  if (codigo === 1) {
    return estadoAdmitido(opciones, { eventoId, compradorId })(Number(valor));
  }
  return {
    enCola: codigo === 0,
    admitido: false,
    posicion: codigo === 0 ? Number(valor) : null,
    actualizarEnSeg: ACTUALIZAR_CADA_SEG,
  };
}

// Al confirmar la compra el comprador deja libre su lugar para el siguiente
export async function salirCola(redis: Redis, eventoId: string, compradorId: string) {
  await redis.zrem(claveAdmitidos(eventoId), compradorId);
}
