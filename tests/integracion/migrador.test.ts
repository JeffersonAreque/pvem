import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import type { Pool } from 'pg';
import { aplicarMigraciones, CARPETA_MIGRACIONES } from '../../src/compartido/migrador';
import { crearPoolPruebas, reiniciarBaseDatos } from '../ayudantes/entorno';

describe('aplicarMigraciones', () => {
  let pool: Pool;

  beforeAll(async () => {
    pool = crearPoolPruebas();
    await reiniciarBaseDatos(pool);
  });

  afterAll(async () => {
    await pool.end();
  });

  it('crea las tablas del esquema inicial', async () => {
    const { rows } = await pool.query<{ table_name: string }>(
      `SELECT table_name FROM information_schema.tables WHERE table_schema = 'public'`,
    );
    const tablas = rows.map((fila) => fila.table_name);
    expect(tablas).toEqual(
      expect.arrayContaining(['usuarios', 'eventos', 'zonas', 'butacas', 'migraciones_aplicadas']),
    );
  });

  it('crea pagos y entradas con la restriccion contra la sobreventa', async () => {
    const { rows } = await pool.query<{ conname: string }>(
      `SELECT conname FROM pg_constraint
       WHERE conrelid = 'entradas'::regclass AND contype = 'u'`,
    );
    expect(rows.map((fila) => fila.conname)).toContain('entradas_evento_id_butaca_id_key');
    const pagos = await pool.query(`SELECT to_regclass('pagos') AS tabla`);
    expect(pagos.rows[0].tabla).toBe('pagos');
  });

  it('no vuelve a aplicar migraciones ya registradas', async () => {
    await expect(aplicarMigraciones(pool, CARPETA_MIGRACIONES)).resolves.toEqual([]);
  });

  it('rechaza un precio de cero o negativo en una zona', async () => {
    const evento = await pool.query<{ id: string }>(
      `INSERT INTO eventos (nombre, recinto, ciudad, fecha_evento)
       VALUES ('Evento de prueba', 'Coliseo', 'Cusco', now()) RETURNING id`,
    );
    await expect(
      pool.query(`INSERT INTO zonas (evento_id, nombre, precio_centimos) VALUES ($1, 'Sur', 0)`, [
        evento.rows[0].id,
      ]),
    ).rejects.toThrow(/precio_centimos/);
  });

  it('DEF-2026-0001: aplica las migraciones en el orden de su prefijo numerico', async () => {
    const carpeta = await mkdtemp(path.join(tmpdir(), 'pvem-migraciones-'));
    try {
      // Se escriben en desorden; 010 depende de la tabla que crea 002
      await writeFile(path.join(carpeta, '010_datos.sql'), 'INSERT INTO orden_prueba VALUES (1);');
      await writeFile(path.join(carpeta, '002_tabla.sql'), 'CREATE TABLE orden_prueba (n INT);');
      await writeFile(path.join(carpeta, 'notas.txt'), 'no es una migracion');
      await expect(aplicarMigraciones(pool, carpeta)).resolves.toEqual([
        '002_tabla.sql',
        '010_datos.sql',
      ]);
    } finally {
      await pool.query('DROP TABLE IF EXISTS orden_prueba');
      await rm(carpeta, { recursive: true, force: true });
    }
  });
});
