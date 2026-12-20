import type Redis from 'ioredis';
import type { Pool } from 'pg';
import { invalidarCache, obtenerConCache } from '../../compartido/cache';
import { ErrorAplicacion } from '../../compartido/errores';
import { claveReserva } from '../reserva/servicio';
import * as repositorio from './repositorio';
import type { Butaca, DetalleEvento, ResumenEvento } from './tipos';

// Cache corta: absorbe picos de lectura sin mostrar datos viejos por mucho tiempo
export const TTL_CACHE_CATALOGO_SEG = 5;
const CLAVE_LISTA = 'catalogo:eventos';

function claveEvento(eventoId: string): string {
  return `catalogo:evento:${eventoId}`;
}

export async function listarEventosPublicados(bd: Pool, redis: Redis): Promise<ResumenEvento[]> {
  return obtenerConCache(redis, CLAVE_LISTA, TTL_CACHE_CATALOGO_SEG, () =>
    repositorio.listarEventos(bd, true),
  );
}

export async function obtenerEventoPublicado(
  bd: Pool,
  redis: Redis,
  eventoId: string,
): Promise<DetalleEvento> {
  const evento = await obtenerConCache(redis, claveEvento(eventoId), TTL_CACHE_CATALOGO_SEG, () =>
    repositorio.obtenerEvento(bd, eventoId),
  );
  if (evento === null || evento.estado !== 'publicado') {
    throw new ErrorAplicacion(404, 'Evento no encontrado');
  }
  return evento;
}

export async function listarButacasDeZona(
  bd: Pool,
  redis: Redis,
  eventoId: string,
  zonaId: string,
): Promise<Butaca[]> {
  await obtenerEventoPublicado(bd, redis, eventoId);
  const butacas = await repositorio.listarButacas(bd, eventoId, zonaId);
  if (butacas === null) {
    throw new ErrorAplicacion(404, 'Zona no encontrada');
  }
  return marcarReservadas(redis, eventoId, butacas);
}

// Disponibilidad en tiempo real: la reserva temporal solo existe en Redis
async function marcarReservadas(
  redis: Redis,
  eventoId: string,
  butacas: Butaca[],
): Promise<Butaca[]> {
  if (butacas.length === 0) {
    return butacas;
  }
  const duenos = await redis.mget(butacas.map((butaca) => claveReserva(eventoId, butaca.id)));
  return butacas.map((butaca, indice) =>
    butaca.estado === 'disponible' && duenos[indice] ? { ...butaca, estado: 'reservada' } : butaca,
  );
}

export async function invalidarCacheEvento(redis: Redis, eventoId: string): Promise<void> {
  await invalidarCache(redis, [CLAVE_LISTA, claveEvento(eventoId)]);
}
