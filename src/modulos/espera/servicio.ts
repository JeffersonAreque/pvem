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

async function admitir(redis: Redis, eventoId: string, compradorId: string, ahora: number) {
  await redis
    .multi()
    .zrem(claveEspera(eventoId), compradorId)
    .zadd(claveAdmitidos(eventoId), ahora, compradorId)
    .exec();
  return ahora;
}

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
  const ahora = Date.now();
  const admitidos = claveAdmitidos(eventoId);
  // Los turnos vencidos liberan su lugar en el cupo
  await redis.zremrangebyscore(admitidos, '-inf', ahora - DURACION_TURNO_MS);
  const responder = estadoAdmitido(opciones, { eventoId, compradorId });
  const admitidoEn = await redis.zscore(admitidos, compradorId);
  if (admitidoEn !== null) {
    return responder(Number(admitidoEn));
  }
  const lugar = await redis.zrank(claveEspera(eventoId), compradorId);
  if (lugar === null) {
    return { enCola: false, admitido: false, posicion: null, actualizarEnSeg: ACTUALIZAR_CADA_SEG };
  }
  const libres = opciones.cupo - (await redis.zcard(admitidos));
  if (lugar < libres) {
    return responder(await admitir(redis, eventoId, compradorId, ahora));
  }
  return {
    enCola: true,
    admitido: false,
    posicion: lugar - Math.max(libres, 0) + 1,
    actualizarEnSeg: ACTUALIZAR_CADA_SEG,
  };
}

// Al confirmar la compra el comprador deja libre su lugar para el siguiente
export async function salirCola(redis: Redis, eventoId: string, compradorId: string) {
  await redis.zrem(claveAdmitidos(eventoId), compradorId);
}
