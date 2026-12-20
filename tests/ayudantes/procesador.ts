import type { FastifyInstance } from 'fastify';
import { construirProcesador, type OpcionesProcesador } from '../../src/procesador/app';

export interface ProcesadorPruebas {
  app: FastifyInstance;
  url: string;
  controlar(cambios: Partial<OpcionesProcesador>): Promise<void>;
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
  };
}
