import 'dotenv/config';
import { leerVariable } from '../config';
import { construirProcesador, type ModoProcesador } from './app';

async function iniciar(): Promise<void> {
  const app = construirProcesador({
    latenciaMs: Number(leerVariable('LATENCIA_PROCESADOR_MS', '150')),
    modo: leerVariable('MODO_PROCESADOR', 'normal') as ModoProcesador,
  });
  for (const senal of ['SIGINT', 'SIGTERM']) {
    process.once(senal, () => void app.close());
  }
  await app.listen({ port: Number(leerVariable('PUERTO_PROCESADOR', '4000')), host: '0.0.0.0' });
  console.log('Procesador de pagos simulado escuchando');
}

iniciar().catch((error: unknown) => {
  console.error('No se pudo iniciar el procesador', error);
  process.exit(1);
});
