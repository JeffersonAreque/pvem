import { randomBytes } from 'node:crypto';
import type Redis from 'ioredis';

export type Rol = 'administrador' | 'comprador';

export interface UsuarioSesion {
  id: string;
  nombre: string;
  rol: Rol;
}

export const COOKIE_SESION = 'pvem_sesion';
export const DURACION_SESION_SEG = 8 * 60 * 60;
const PREFIJO = 'sesion:';

export async function crearSesion(redis: Redis, usuario: UsuarioSesion): Promise<string> {
  const token = randomBytes(32).toString('hex');
  await redis.set(PREFIJO + token, JSON.stringify(usuario), 'EX', DURACION_SESION_SEG);
  return token;
}

export async function leerSesion(redis: Redis, token: string): Promise<UsuarioSesion | null> {
  const guardado = await redis.get(PREFIJO + token);
  return guardado === null ? null : (JSON.parse(guardado) as UsuarioSesion);
}

export async function cerrarSesion(redis: Redis, token: string): Promise<void> {
  await redis.del(PREFIJO + token);
}
