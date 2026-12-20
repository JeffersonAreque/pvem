import { Pool, type PoolClient } from 'pg';

// Permite usar la misma funcion con el pool o dentro de una transaccion
export type Consultable = Pool | PoolClient;

export function crearPool(url: string): Pool {
  return new Pool({ connectionString: url, max: 20 });
}

export async function enTransaccion<T>(
  pool: Pool,
  trabajo: (cliente: PoolClient) => Promise<T>,
): Promise<T> {
  const cliente = await pool.connect();
  try {
    await cliente.query('BEGIN');
    const resultado = await trabajo(cliente);
    await cliente.query('COMMIT');
    return resultado;
  } catch (error) {
    await cliente.query('ROLLBACK');
    throw error;
  } finally {
    cliente.release();
  }
}
