import type { FastifyInstance } from 'fastify';
import { construirProcesador, type OpcionesProcesador } from '../../src/procesador/app';

export interface ProcesadorPruebas {
  app: FastifyInstance;
  url: string;
  controlar(cambios: Partial<OpcionesProcesador>): Promise<void>;
  cerrar(): Promise<void>;
}

// Levanta el procesador simulado en un puerto libre para probar con HTTP real
export async function levantarProcesador(latenciaMs = 0): Promise<ProcesadorPruebas> {
  const app = construirProcesador({ latenciaMs, modo: 'normal' });
  const direccion = await app.listen({ port: 0, host: '127.0.0.1' });
  return {
    app,
    url: direccion,
    async controlar(cambios) {
      await app.inject({ method: 'PUT', url: '/v1/control', payload: cambios });
    },
    // Las pruebas de tiempo limite dejan cobros en espera que el cliente ya abandono;
    // close() esperaria a que terminen, asi que se cortan las conexiones abiertas
    async cerrar() {
      app.server.closeAllConnections();
      await app.close();
    },
  };
}
