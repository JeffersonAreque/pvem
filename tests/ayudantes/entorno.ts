import 'dotenv/config';
import type { FastifyInstance } from 'fastify';
import Redis from 'ioredis';
import { Pool } from 'pg';
import { construirApp, type Dependencias } from '../../src/app';
import { ErrorProcesador } from '../../src/modulos/pago/clienteProcesador';
import { aplicarMigraciones, CARPETA_MIGRACIONES } from '../../src/compartido/migrador';

const URL_BD =
  process.env.DATABASE_URL_PRUEBAS ?? 'postgres://pvem:pvem@localhost:5433/pvem_pruebas';
// En local Redis exige la clave de .env; en CI el servicio de pruebas no tiene clave
const CLAVE_REDIS = process.env.REDIS_CLAVE ? `:${process.env.REDIS_CLAVE}@` : '';
const URL_REDIS = process.env.REDIS_URL_PRUEBAS ?? `redis://${CLAVE_REDIS}localhost:6379/1`;
export const KAFKA_PRUEBAS = process.env.KAFKA_BROKERS_PRUEBAS ?? 'localhost:9092';
export const SECRETO_PRUEBAS = 'secreto-de-pruebas-con-al-menos-32-caracteres';

export function crearPoolPruebas(): Pool {
  return new Pool({ connectionString: URL_BD, max: 5 });
}

export function crearRedisPruebas(): Redis {
  return new Redis(URL_REDIS, { maxRetriesPerRequest: 2 });
}

// Por defecto el procesador no responde y las compras aprobadas no se publican;
// las pruebas de pago y registro pasan sus propias implementaciones
export function crearAppPruebas(
  bd: Pool,
  redis: Redis,
  extra: Partial<Dependencias> = {},
): Promise<FastifyInstance> {
  return construirApp({
    bd,
    redis,
    secretoSesion: SECRETO_PRUEBAS,
    procesador: {
      cobrar: async () => {
        throw new ErrorProcesador('sin procesador en esta prueba');
      },
    },
    publicador: { publicarCompra: async () => undefined },
    proteccionCsrf: false,
    ...extra,
  });
}

// Deja la base de pruebas vacia y con el esquema vigente
export async function reiniciarBaseDatos(pool: Pool): Promise<void> {
  await pool.query('DROP SCHEMA public CASCADE');
  await pool.query('CREATE SCHEMA public');
  await aplicarMigraciones(pool, CARPETA_MIGRACIONES);
}
