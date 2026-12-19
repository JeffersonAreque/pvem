import { Pool } from 'pg';

export function crearPool(url: string): Pool {
  return new Pool({ connectionString: url, max: 20 });
}
