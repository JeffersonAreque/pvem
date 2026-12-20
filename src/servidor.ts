import { construirApp } from './app';
import { crearPool } from './compartido/baseDatos';
import { asegurarTopico, crearKafka, crearProductor } from './compartido/kafka';
import { crearClienteRedis } from './compartido/redis';
import { cargarConfiguracion } from './config';
import { crearClienteProcesador } from './modulos/pago/clienteProcesador';
import { iniciarConsumidor } from './modulos/registro/consumidor';
import { crearPublicadorKafka } from './modulos/registro/publicador';

async function iniciar(): Promise<void> {
  const config = cargarConfiguracion();
  const bd = crearPool(config.databaseUrl);
  const redis = crearClienteRedis(config.redisUrl);
  const kafka = crearKafka(config.kafkaBrokers);
  await asegurarTopico(kafka);
  const productor = await crearProductor(kafka);
  const app = await construirApp({
    bd,
    redis,
    secretoSesion: config.secretoSesion,
    cupoSalaEspera: config.cupoSalaEspera,
    confiarProxy: config.confiarProxy,
    procesador: crearClienteProcesador(config.urlProcesador),
    publicador: crearPublicadorKafka(productor),
  });
  const consumidor = await iniciarConsumidor({ kafka, bd, redis, log: app.log });
  app.addHook('onClose', async () => {
    await consumidor.disconnect();
    await productor.disconnect();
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
