import type Redis from 'ioredis';

// Si Redis falla, se responde desde la base de datos en lugar de cortar la venta
export async function obtenerConCache<T>(
  redis: Redis,
  clave: string,
  ttlSegundos: number,
  cargar: () => Promise<T>,
): Promise<T> {
  const guardado = await redis.get(clave).catch(() => null);
  if (guardado !== null) {
    return JSON.parse(guardado) as T;
  }
  const valor = await cargar();
  await redis.set(clave, JSON.stringify(valor), 'EX', ttlSegundos).catch(() => undefined);
  return valor;
}

export async function invalidarCache(redis: Redis, claves: string[]): Promise<void> {
  await redis.del(...claves).catch(() => undefined);
}
