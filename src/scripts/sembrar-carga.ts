import 'dotenv/config';
import { crearPool } from '../compartido/baseDatos';
import { sembrarCompradoresCarga } from '../compartido/semillas';
import { leerVariable } from '../config';

// 1 000 compradores para TC_RES_001 y 100 adicionales para la carga de apertura
const CANTIDAD = 1100;

async function ejecutar(): Promise<void> {
  const pool = crearPool(leerVariable('DATABASE_URL'));
  try {
    const nuevos = await sembrarCompradoresCarga(
      pool,
      leerVariable('SEMILLA_CLAVE_COMPRADOR'),
      CANTIDAD,
    );
    console.log(`Compradores de carga creados: ${nuevos}`);
  } finally {
    await pool.end();
  }
}

ejecutar().catch((error: unknown) => {
  console.error('Fallo la carga de compradores de prueba', error);
  process.exit(1);
});
