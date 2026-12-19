import type { FastifyError, FastifyInstance } from 'fastify';

export class ErrorAplicacion extends Error {
  constructor(
    public readonly codigoHttp: number,
    mensaje: string,
  ) {
    super(mensaje);
  }
}

// Respuestas de error uniformes y sin detalles internos (trazas, SQL)
export function registrarManejoErrores(app: FastifyInstance): void {
  app.setErrorHandler((error: FastifyError, solicitud, respuesta) => {
    if (error instanceof ErrorAplicacion) {
      return respuesta.code(error.codigoHttp).send({ error: error.message });
    }
    if (error.validation) {
      return respuesta.code(400).send({ error: 'Datos de entrada no validos' });
    }
    if (error.statusCode !== undefined && error.statusCode < 500) {
      return respuesta.code(error.statusCode).send({ error: 'Solicitud no valida' });
    }
    solicitud.log.error({ err: error }, 'error no controlado');
    return respuesta.code(500).send({ error: 'Error interno del servidor' });
  });
  app.setNotFoundHandler((_solicitud, respuesta) =>
    respuesta.code(404).send({ error: 'Recurso no encontrado' }),
  );
}
