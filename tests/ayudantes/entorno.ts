import Redis from 'ioredis';
import { Pool } from 'pg';
import { aplicarMigraciones, CARPETA_MIGRACIONES } from '../../src/compartido/migrador';

const URL_BD =
  process.env.DATABASE_URL_PRUEBAS ?? 'postgres://pvem:pvem@localhost:5433/pvem_pruebas';
const URL_REDIS = process.env.REDIS_URL_PRUEBAS ?? 'redis://localhost:6379/1';

export function crearPoolPruebas(): Pool {
  return new Pool({ connectionString: URL_BD, max: 5 });
}

export function crearRedisPruebas(): Redis {
  return new Redis(URL_REDIS, { maxRetriesPerRequest: 2 });
}

// Deja la base de pruebas vacia y con el esquema vigente
export async function reiniciarBaseDatos(pool: Pool): Promise<void> {
  await pool.query('DROP SCHEMA public CASCADE');
  await pool.query('CREATE SCHEMA public');
  await aplicarMigraciones(pool, CARPETA_MIGRACIONES);
}
