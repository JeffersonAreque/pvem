import { construirApp } from './app';
import { cargarConfiguracion } from './config';

async function iniciar(): Promise<void> {
  const config = cargarConfiguracion();
  const app = await construirApp();
  await app.listen({ port: config.puerto, host: '0.0.0.0' });
}

iniciar().catch((error: unknown) => {
  console.error('No se pudo iniciar el servidor', error);
  process.exit(1);
});
