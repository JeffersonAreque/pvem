import type Redis from 'ioredis';
import type { Pool } from 'pg';
import { enTransaccion } from '../../compartido/baseDatos';
import { generarHashClave, verificarClave } from '../../compartido/contrasena';
import { ErrorAplicacion } from '../../compartido/errores';
import { obtenerEvento } from '../catalogo/repositorio';
import { invalidarCacheEvento } from '../catalogo/servicio';
import type { DetalleEvento } from '../catalogo/tipos';
import * as repositorio from './repositorio';
import type { CambiosEvento, DatosEvento } from './repositorio';
import { crearSesion, type UsuarioSesion } from './sesiones';

const MENSAJE_CREDENCIALES = 'Correo o clave incorrectos';
// Hash de una clave descartable: iguala el tiempo de respuesta cuando el correo no existe
const HASH_SENUELO = generarHashClave('clave-inexistente');

export async function iniciarSesion(
  bd: Pool,
  redis: Redis,
  correo: string,
  clave: string,
): Promise<{ token: string; usuario: UsuarioSesion }> {
  const guardado = await repositorio.buscarUsuarioPorCorreo(bd, correo);
  const valida = await verificarClave(clave, guardado?.hashClave ?? (await HASH_SENUELO));
  if (guardado === null || !valida) {
    throw new ErrorAplicacion(401, MENSAJE_CREDENCIALES);
  }
  const usuario: UsuarioSesion = { id: guardado.id, nombre: guardado.nombre, rol: guardado.rol };
  return { token: await crearSesion(redis, usuario), usuario };
}

function validarZonasUnicas(datos: DatosEvento): void {
  const nombres = new Set(datos.zonas.map((zona) => zona.nombre));
  if (nombres.size !== datos.zonas.length) {
    throw new ErrorAplicacion(400, 'Cada zona puede configurarse una sola vez por evento');
  }
}

export async function crearEvento(bd: Pool, datos: DatosEvento): Promise<DetalleEvento> {
  validarZonasUnicas(datos);
  const eventoId = await enTransaccion(bd, async (cliente) => {
    const id = await repositorio.insertarEvento(cliente, datos, 'borrador');
    if (id === null) {
      throw new ErrorAplicacion(409, 'Ya existe un evento con ese nombre y fecha');
    }
    for (const zona of datos.zonas) {
      await repositorio.insertarZonaConButacas(cliente, id, zona);
    }
    return id;
  });
  return (await obtenerEvento(bd, eventoId)) as DetalleEvento;
}

export async function modificarEvento(
  bd: Pool,
  redis: Redis,
  eventoId: string,
  cambios: CambiosEvento,
): Promise<DetalleEvento> {
  if (!(await repositorio.actualizarEvento(bd, eventoId, cambios))) {
    throw new ErrorAplicacion(404, 'Evento no encontrado');
  }
  await invalidarCacheEvento(redis, eventoId);
  return (await obtenerEvento(bd, eventoId)) as DetalleEvento;
}
