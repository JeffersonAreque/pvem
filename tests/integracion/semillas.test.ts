import type { Pool } from 'pg';
import { verificarClave } from '../../src/compartido/contrasena';
import {
  EVENTOS_EJEMPLO,
  sembrarCompradoresCarga,
  sembrarDatos,
} from '../../src/compartido/semillas';
import { crearPoolPruebas, reiniciarBaseDatos } from '../ayudantes/entorno';

const CLAVES = { administrador: 'clave-admin-prueba', comprador: 'clave-comprador-prueba' };

describe('sembrarDatos', () => {
  let pool: Pool;

  beforeAll(async () => {
    pool = crearPoolPruebas();
    await reiniciarBaseDatos(pool);
  });

  afterAll(async () => {
    await pool.end();
  });

  it('carga los eventos de ejemplo con cuatro zonas de 200 butacas', async () => {
    await expect(sembrarDatos(pool, CLAVES)).resolves.toBe(EVENTOS_EJEMPLO.length);
    const { rows } = await pool.query<{ total: string }>('SELECT count(*) AS total FROM butacas');
    expect(Number(rows[0].total)).toBe(EVENTOS_EJEMPLO.length * 4 * 200);
  });

  it('incluye la butaca B-12 de la zona Occidente que usa TC_RES_001', async () => {
    const { rows } = await pool.query(
      `SELECT b.id FROM butacas b JOIN zonas z ON z.id = b.zona_id
       WHERE z.nombre = 'Occidente' AND b.codigo = 'B-12'`,
    );
    expect(rows).toHaveLength(EVENTOS_EJEMPLO.length);
  });

  it('es idempotente al ejecutarse dos veces', async () => {
    await expect(sembrarDatos(pool, CLAVES)).resolves.toBe(0);
    const { rows } = await pool.query<{ total: string }>('SELECT count(*) AS total FROM eventos');
    expect(Number(rows[0].total)).toBe(EVENTOS_EJEMPLO.length);
  });

  it('guarda las claves con hash y no en texto plano', async () => {
    const { rows } = await pool.query<{ hash_clave: string; rol: string }>(
      `SELECT hash_clave, rol FROM usuarios WHERE correo = 'admin@pvem.pe'`,
    );
    expect(rows[0].rol).toBe('administrador');
    expect(rows[0].hash_clave).not.toContain(CLAVES.administrador);
    await expect(verificarClave(CLAVES.administrador, rows[0].hash_clave)).resolves.toBe(true);
  });

  it('crea los compradores de carga una sola vez y con la clave indicada', async () => {
    await expect(sembrarCompradoresCarga(pool, 'clave-carga', 3)).resolves.toBe(3);
    await expect(sembrarCompradoresCarga(pool, 'clave-carga', 3)).resolves.toBe(0);
    const { rows } = await pool.query<{ hash_clave: string }>(
      `SELECT hash_clave FROM usuarios WHERE correo = 'carga0003@pvem.pe' AND rol = 'comprador'`,
    );
    await expect(verificarClave('clave-carga', rows[0].hash_clave)).resolves.toBe(true);
  });
});
