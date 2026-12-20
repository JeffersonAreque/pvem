import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import type { Pool, PoolClient } from 'pg';

// Desde src/compartido o dist/compartido la carpeta queda dos niveles arriba
export const CARPETA_MIGRACIONES = path.resolve(__dirname, '..', '..', 'migraciones');

// Evita que dos instancias de la app migren a la vez al arrancar
const LLAVE_BLOQUEO = 7310;

const TABLA_CONTROL = `CREATE TABLE IF NOT EXISTS migraciones_aplicadas (
  nombre VARCHAR(200) PRIMARY KEY,
  aplicada_en TIMESTAMPTZ NOT NULL DEFAULT now()
)`;

async function listarPendientes(cliente: PoolClient, carpeta: string): Promise<string[]> {
  const { rows } = await cliente.query<{ nombre: string }>(
    'SELECT nombre FROM migraciones_aplicadas',
  );
  const aplicadas = new Set(rows.map((fila) => fila.nombre));
  // El prefijo numerico de cada archivo fija el orden de aplicacion
  const archivos = (await readdir(carpeta))
    .filter((a) => a.endsWith('.sql'))
    .sort((a, b) => a.localeCompare(b));
  return archivos.filter((archivo) => !aplicadas.has(archivo));
}

async function aplicarUna(cliente: PoolClient, carpeta: string, nombre: string): Promise<void> {
  const sql = await readFile(path.join(carpeta, nombre), 'utf8');
  await cliente.query('BEGIN');
  try {
    await cliente.query(sql);
    await cliente.query('INSERT INTO migraciones_aplicadas (nombre) VALUES ($1)', [nombre]);
    await cliente.query('COMMIT');
  } catch (error) {
    await cliente.query('ROLLBACK');
    throw error;
  }
}

export async function aplicarMigraciones(pool: Pool, carpeta: string): Promise<string[]> {
  const cliente = await pool.connect();
  try {
    await cliente.query('SELECT pg_advisory_lock($1)', [LLAVE_BLOQUEO]);
    await cliente.query(TABLA_CONTROL);
    const pendientes = await listarPendientes(cliente, carpeta);
    for (const nombre of pendientes) {
      await aplicarUna(cliente, carpeta, nombre);
    }
    return pendientes;
  } finally {
    await cliente.query('SELECT pg_advisory_unlock($1)', [LLAVE_BLOQUEO]);
    cliente.release();
  }
}
