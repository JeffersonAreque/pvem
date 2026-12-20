import 'dotenv/config';
import { crearPool } from '../compartido/baseDatos';
import { aplicarMigraciones, CARPETA_MIGRACIONES } from '../compartido/migrador';
import { leerVariable } from '../config';

async function ejecutar(): Promise<void> {
  const pool = crearPool(leerVariable('DATABASE_URL'));
  try {
    const aplicadas = await aplicarMigraciones(pool, CARPETA_MIGRACIONES);
    const detalle = aplicadas.length > 0 ? aplicadas.join(', ') : 'ninguna pendiente';
    console.log(`Migraciones aplicadas: ${detalle}`);
  } finally {
    await pool.end();
  }
}

ejecutar().catch((error: unknown) => {
  console.error('Fallo la migracion', error);
  process.exit(1);
});
