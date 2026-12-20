import type { FastifyInstance } from 'fastify';
import { DURACION_TURNO_MS } from '../../src/modulos/espera/servicio';
import { firmarTurno } from '../../src/modulos/espera/turno';
import { SECRETO_PRUEBAS } from './entorno';

const compradores = new Map<string, string>();

async function compradorDe(app: FastifyInstance, cookie: string): Promise<string> {
  const guardado = compradores.get(cookie);
  if (guardado !== undefined) {
    return guardado;
  }
  const respuesta = await app.inject({
    method: 'GET',
    url: '/api/v1/sesiones/actual',
    headers: { cookie },
  });
  const id = String(respuesta.json().usuario?.id ?? '0');
  compradores.set(cookie, id);
  return id;
}

// Turno vigente como el que entrega la sala de espera al admitir al comprador; las pruebas
// de RES y PAG no pasan por la cola, que tiene sus propias pruebas
export async function turnoPara(
  app: FastifyInstance,
  cookie: string,
  eventoId: string,
): Promise<string> {
  const compradorId = await compradorDe(app, cookie);
  return firmarTurno(SECRETO_PRUEBAS, {
    eventoId,
    compradorId,
    expira: Date.now() + DURACION_TURNO_MS,
  });
}
