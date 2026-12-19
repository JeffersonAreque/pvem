import 'dotenv/config';
import { crearPool } from '../compartido/baseDatos';
import { sembrarDatos } from '../compartido/semillas';
import { leerVariable } from '../config';

async function ejecutar(): Promise<void> {
  const pool = crearPool(leerVariable('DATABASE_URL'));
  try {
    const nuevos = await sembrarDatos(pool, {
      administrador: leerVariable('SEMILLA_CLAVE_ADMINISTRADOR'),
      comprador: leerVariable('SEMILLA_CLAVE_COMPRADOR'),
    });
    console.log(`Datos de ejemplo cargados; eventos nuevos: ${nuevos}`);
  } finally {
    await pool.end();
  }
}

ejecutar().catch((error: unknown) => {
  console.error('Fallo la carga de datos de ejemplo', error);
  process.exit(1);
});
