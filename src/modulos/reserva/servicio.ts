import type Redis from 'ioredis';
import type { Pool } from 'pg';
import { ErrorAplicacion } from '../../compartido/errores';
import { buscarButaca, detallarButacas, type DetalleButaca } from './repositorio';

export interface SolicitudReserva {
  eventoId: string;
  butacaId: string;
  compradorId: string;
}

export interface ReservasComprador {
  eventoId: string;
  reservas: DetalleButaca[];
  totalCentimos: number;
}

export function claveReserva(eventoId: string, butacaId: string): string {
  return `reserva:${eventoId}:${butacaId}`;
}

export function claveReservasComprador(eventoId: string, compradorId: string): string {
  return `reservas:${eventoId}:${compradorId}`;
}

// INCORRECTO a proposito (DEF-2026-0007): consultar y luego escribir, como el ejemplo de la
// seccion 4.4 del SQP. Dos solicitudes simultaneas pueden ver la butaca libre y quedarse ambas
// con ella. Se corrige en v0.2.1 con la operacion atomica SET NX EX.
async function apartarButaca(redis: Redis, clave: string, compradorId: string): Promise<boolean> {
  if (!(await redis.get(clave))) {
    await redis.set(clave, compradorId); // sin NX ni expiracion
    return true;
  }
  return false;
}

export async function reservarButaca(
  bd: Pool,
  redis: Redis,
  solicitud: SolicitudReserva,
): Promise<DetalleButaca> {
  const { eventoId, butacaId, compradorId } = solicitud;
  const butaca = await buscarButaca(bd, eventoId, butacaId);
  if (butaca === null) {
    throw new ErrorAplicacion(404, 'Butaca no encontrada');
  }
  if (butaca.vendida) {
    throw new ErrorAplicacion(409, 'Butaca no disponible');
  }
  const propias = claveReservasComprador(eventoId, compradorId);
  if ((await redis.scard(propias)) >= butaca.maxButacasComprador) {
    throw new ErrorAplicacion(409, 'Alcanzo el maximo de butacas por comprador para este evento');
  }
  if (!(await apartarButaca(redis, claveReserva(eventoId, butacaId), compradorId))) {
    throw new ErrorAplicacion(409, 'Butaca no disponible');
  }
  await redis.sadd(propias, butacaId);
  const { codigo, zona, precioCentimos } = butaca;
  return { butacaId, codigo, zona, precioCentimos };
}

// Butacas cuya reserva sigue a nombre del comprador; descarta las que ya no le pertenecen
export async function butacasDelComprador(
  redis: Redis,
  eventoId: string,
  compradorId: string,
): Promise<string[]> {
  const propias = claveReservasComprador(eventoId, compradorId);
  const butacas = await redis.smembers(propias);
  if (butacas.length === 0) {
    return [];
  }
  const duenos = await redis.mget(butacas.map((butaca) => claveReserva(eventoId, butaca)));
  const ajenas = butacas.filter((_butaca, indice) => duenos[indice] !== compradorId);
  if (ajenas.length > 0) {
    await redis.srem(propias, ...ajenas);
  }
  return butacas.filter((_butaca, indice) => duenos[indice] === compradorId);
}

export async function listarReservas(
  bd: Pool,
  redis: Redis,
  eventoId: string,
  compradorId: string,
): Promise<ReservasComprador> {
  const butacas = await butacasDelComprador(redis, eventoId, compradorId);
  const reservas = butacas.length > 0 ? await detallarButacas(bd, eventoId, butacas) : [];
  const totalCentimos = reservas.reduce((suma, reserva) => suma + reserva.precioCentimos, 0);
  return { eventoId, reservas, totalCentimos };
}

// Al emitir las entradas la reserva temporal deja de ser necesaria
export async function liberarReservas(
  redis: Redis,
  eventoId: string,
  compradorId: string,
  butacaIds: string[],
): Promise<void> {
  const claves = butacaIds.map((butaca) => claveReserva(eventoId, butaca));
  await redis
    .multi()
    .del(...claves)
    .srem(claveReservasComprador(eventoId, compradorId), ...butacaIds)
    .exec();
}
