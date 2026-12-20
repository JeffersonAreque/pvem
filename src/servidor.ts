import { construirApp } from './app';
import { crearPool } from './compartido/baseDatos';
import { crearClienteRedis } from './compartido/redis';
import { cargarConfiguracion } from './config';

async function iniciar(): Promise<void> {
  const config = cargarConfiguracion();
  const bd = crearPool(config.databaseUrl);
  const redis = crearClienteRedis(config.redisUrl);
  const app = await construirApp({
    bd,
    redis,
    secretoSesion: config.secretoSesion,
    cupoSalaEspera: config.cupoSalaEspera,
  });
  app.addHook('onClose', async () => {
    await bd.end();
    redis.disconnect();
  });
  for (const senal of ['SIGINT', 'SIGTERM']) {
    process.once(senal, () => void app.close());
  }
  await app.listen({ port: config.puerto, host: '0.0.0.0' });
}

iniciar().catch((error: unknown) => {
  console.error('No se pudo iniciar el servidor', error);
  process.exit(1);
});
