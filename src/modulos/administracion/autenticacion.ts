import type { FastifyRequest } from 'fastify';
import { ErrorAplicacion } from '../../compartido/errores';
import { COOKIE_SESION, leerSesion, type Rol, type UsuarioSesion } from './sesiones';

export function tokenDeSolicitud(solicitud: FastifyRequest): string | null {
  const cookie = solicitud.cookies[COOKIE_SESION];
  if (cookie === undefined) {
    return null;
  }
  const firmado = solicitud.unsignCookie(cookie);
  return firmado.valid ? firmado.value : null;
}

export async function usuarioDeSolicitud(solicitud: FastifyRequest): Promise<UsuarioSesion | null> {
  const token = tokenDeSolicitud(solicitud);
  return token === null ? null : leerSesion(solicitud.server.redis, token);
}

export async function exigirUsuario(solicitud: FastifyRequest, rol: Rol): Promise<UsuarioSesion> {
  const usuario = await usuarioDeSolicitud(solicitud);
  if (usuario === null) {
    throw new ErrorAplicacion(401, 'Debe iniciar sesion');
  }
  if (usuario.rol !== rol) {
    throw new ErrorAplicacion(403, 'No tiene permisos para esta accion');
  }
  return usuario;
}

export function requerirRol(rol: Rol) {
  return async (solicitud: FastifyRequest): Promise<void> => {
    await exigirUsuario(solicitud, rol);
  };
}
