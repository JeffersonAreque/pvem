import type { FastifyInstance } from 'fastify';
import { ErrorAplicacion } from '../../compartido/errores';
import { opcionesCookie } from '../../compartido/seguridad';
import { listarEventos, obtenerEvento } from '../catalogo/repositorio';
import { requerirRol, tokenDeSolicitud, usuarioDeSolicitud } from './autenticacion';
import { CUERPO_CAMBIOS_EVENTO, CUERPO_EVENTO, CUERPO_SESION, PARAMS_EVENTO } from './esquemas';
import type { CambiosEvento, DatosEvento } from './repositorio';
import { crearEvento, iniciarSesion, modificarEvento } from './servicio';
import { cerrarSesion, COOKIE_SESION, DURACION_SESION_SEG } from './sesiones';

interface CuerpoSesion {
  correo: string;
  clave: string;
}
interface ParamsEvento {
  eventoId: string;
}

const OPCIONES_COOKIE = { ...opcionesCookie(), maxAge: DURACION_SESION_SEG };

function rutaIniciarSesion(app: FastifyInstance): void {
  app.post<{ Body: CuerpoSesion }>(
    '/api/v1/sesiones',
    { schema: { tags: ['sesiones'], body: CUERPO_SESION } },
    async (solicitud, respuesta) => {
      const { correo, clave } = solicitud.body;
      const { token, usuario } = await iniciarSesion(app.bd, app.redis, correo, clave);
      respuesta.setCookie(COOKIE_SESION, token, OPCIONES_COOKIE);
      return { usuario };
    },
  );
}

function rutasSesionActual(app: FastifyInstance): void {
  const schema = { tags: ['sesiones'] };
  app.get('/api/v1/sesiones/actual', { schema }, async (solicitud) => {
    const usuario = await usuarioDeSolicitud(solicitud);
    if (usuario === null) {
      throw new ErrorAplicacion(401, 'Debe iniciar sesion');
    }
    return { usuario };
  });
  app.delete('/api/v1/sesiones/actual', { schema }, async (solicitud, respuesta) => {
    const token = tokenDeSolicitud(solicitud);
    if (token !== null) {
      await cerrarSesion(app.redis, token);
    }
    return respuesta.clearCookie(COOKIE_SESION, opcionesCookie()).code(204).send();
  });
}

function rutasEventos(app: FastifyInstance): void {
  const base = { tags: ['administracion'] };
  const opciones = { preHandler: requerirRol('administrador') };
  app.get('/api/v1/administracion/eventos', { ...opciones, schema: base }, async () =>
    listarEventos(app.bd, false),
  );
  app.get<{ Params: ParamsEvento }>(
    '/api/v1/administracion/eventos/:eventoId',
    { ...opciones, schema: { ...base, params: PARAMS_EVENTO } },
    async (solicitud) => {
      const evento = await obtenerEvento(app.bd, solicitud.params.eventoId);
      if (evento === null) {
        throw new ErrorAplicacion(404, 'Evento no encontrado');
      }
      return evento;
    },
  );
  app.post<{ Body: DatosEvento }>(
    '/api/v1/administracion/eventos',
    { ...opciones, schema: { ...base, body: CUERPO_EVENTO } },
    async (solicitud, respuesta) =>
      respuesta.code(201).send(await crearEvento(app.bd, solicitud.body)),
  );
  app.patch<{ Params: ParamsEvento; Body: CambiosEvento }>(
    '/api/v1/administracion/eventos/:eventoId',
    { ...opciones, schema: { ...base, params: PARAMS_EVENTO, body: CUERPO_CAMBIOS_EVENTO } },
    async (solicitud) =>
      modificarEvento(app.bd, app.redis, solicitud.params.eventoId, solicitud.body),
  );
}

export async function rutasAdministracion(app: FastifyInstance): Promise<void> {
  rutaIniciarSesion(app);
  rutasSesionActual(app);
  rutasEventos(app);
}
