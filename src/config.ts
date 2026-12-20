import 'dotenv/config';

export interface Configuracion {
  puerto: number;
  entorno: string;
  databaseUrl: string;
  redisUrl: string;
  secretoSesion: string;
  kafkaBrokers: string;
  urlProcesador: string;
  cupoSalaEspera: number;
  // false o las IP / CIDR del proxy; nunca "todos", que permitiria falsificar X-Forwarded-For
  confiarProxy: string | false;
}

export function leerVariable(nombre: string, valorPorDefecto?: string): string {
  const valor = process.env[nombre] ?? valorPorDefecto;
  if (valor === undefined || valor === '') {
    throw new Error(`Falta la variable de entorno ${nombre}`);
  }
  return valor;
}

export function leerProxy(valor: string): string | false {
  const limpio = valor.trim();
  if (limpio === '' || limpio === 'false') {
    return false;
  }
  if (limpio === 'true' || limpio === '*') {
    throw new Error('CONFIAR_PROXY debe ser la IP o el CIDR del proxy, no "true"');
  }
  return limpio;
}

export function cargarConfiguracion(): Configuracion {
  return {
    puerto: Number(leerVariable('PUERTO', '3000')),
    entorno: leerVariable('NODE_ENV', 'development'),
    databaseUrl: leerVariable('DATABASE_URL'),
    redisUrl: leerVariable('REDIS_URL'),
    secretoSesion: leerVariable('SECRETO_SESION'),
    kafkaBrokers: leerVariable('KAFKA_BROKERS', 'localhost:9092'),
    urlProcesador: leerVariable('URL_PROCESADOR', 'http://localhost:4000'),
    cupoSalaEspera: Number(leerVariable('CUPO_SALA_ESPERA', '1000')),
    confiarProxy: leerProxy(leerVariable('CONFIAR_PROXY', 'false')),
  };
}
