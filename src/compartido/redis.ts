import Redis from 'ioredis';

export function crearClienteRedis(url: string): Redis {
  return new Redis(url, { maxRetriesPerRequest: 2 });
}
