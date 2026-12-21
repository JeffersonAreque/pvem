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

const MENSAJE_MAXIMO = 'Alcanzo el maximo de butacas por comprador para este evento';

export function claveReserva(eventoId: string, butacaId: string): string {
  return `reserva:${eventoId}:${butacaId}`;
}

export function claveReservasComprador(eventoId: string, compradorId: string): string {
  return `reservas:${eventoId}:${compradorId}`;
}

// RNF-03 y RNF-10: la reserva expira sola a los 10 minutos
export const TTL_RESERVA_SEG = 600;

// CORRECTO (corrige DEF-2026-0007): operacion atomica, como el ejemplo de la seccion 4.4 del
// SQP. Solo la primera solicitud obtiene la butaca.
async function apartarButaca(redis: Redis, clave: string, compradorId: string): Promise<boolean> {
  const resultado = await redis.set(clave, compradorId, 'EX', TTL_RESERVA_SEG, 'NX');
  return resultado === 'OK';
}

// DEF-2026-0005: agregar y despues contar en una sola transaccion. Si se paso del maximo se
// deshace; dos solicitudes simultaneas pueden rechazarse ambas, pero nunca se supera el limite.
async function sumarAlComprador(
  redis: Redis,
  claves: { propias: string; reserva: string },
  butacaId: string,
  maximo: number,
): Promise<boolean> {
  const resultado = await redis
    .multi()
    .sadd(claves.propias, butacaId)
    .scard(claves.propias)
    .expire(claves.propias, TTL_RESERVA_SEG)
    .exec();
  const cantidad = Number(resultado?.[1]?.[1] ?? 0);
  if (cantidad <= maximo) {
    return true;
  }
  await redis.multi().srem(claves.propias, butacaId).del(claves.reserva).exec();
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
  // Descarta del conjunto las reservas vencidas antes de contar
  const vigentes = await butacasDelComprador(redis, eventoId, compradorId);
  if (vigentes.length >= butaca.maxButacasComprador) {
    throw new ErrorAplicacion(409, MENSAJE_MAXIMO);
  }
  const claves = {
    propias: claveReservasComprador(eventoId, compradorId),
    reserva: claveReserva(eventoId, butacaId),
  };
  if (!(await apartarButaca(redis, claves.reserva, compradorId))) {
    throw new ErrorAplicacion(409, 'Butaca no disponible');
  }
  if (!(await sumarAlComprador(redis, claves, butacaId, butaca.maxButacasComprador))) {
    throw new ErrorAplicacion(409, MENSAJE_MAXIMO);
  }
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
