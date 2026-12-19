import type { Pool } from 'pg';
import { generarHashClave } from './contrasena';

export type NombreZona = 'Occidente' | 'Oriente' | 'Norte' | 'Sur';

interface ZonaEjemplo {
  nombre: NombreZona;
  precioCentimos: number;
}

interface EventoEjemplo {
  nombre: string;
  recinto: string;
  ciudad: string;
  fechaEvento: string;
  maxButacasComprador: number;
  zonas: ZonaEjemplo[];
}

// Cada zona tiene filas A a J con 20 butacas: 200 por zona; B-12 existe en todas
export const FILAS_EJEMPLO = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J'];
export const BUTACAS_POR_FILA = 20;

const ZONAS_ESTADIO: ZonaEjemplo[] = [
  { nombre: 'Occidente', precioCentimos: 25000 },
  { nombre: 'Oriente', precioCentimos: 18000 },
  { nombre: 'Norte', precioCentimos: 9000 },
  { nombre: 'Sur', precioCentimos: 9000 },
];

export const EVENTOS_EJEMPLO: EventoEjemplo[] = [
  {
    nombre: 'Festival Rock Andino 2027',
    recinto: 'Estadio Nacional',
    ciudad: 'Lima',
    fechaEvento: '2027-03-20T20:00:00-05:00',
    maxButacasComprador: 4,
    zonas: ZONAS_ESTADIO,
  },
  {
    nombre: 'Final de la Liga Nacional de Voleibol',
    recinto: 'Coliseo Eduardo Dibos',
    ciudad: 'Lima',
    fechaEvento: '2027-04-10T18:00:00-05:00',
    maxButacasComprador: 6,
    zonas: [
      { nombre: 'Occidente', precioCentimos: 12000 },
      { nombre: 'Oriente', precioCentimos: 8000 },
      { nombre: 'Norte', precioCentimos: 4500 },
      { nombre: 'Sur', precioCentimos: 4500 },
    ],
  },
  {
    nombre: 'Clasico del Sur: Melgar contra Cienciano',
    recinto: 'Estadio Monumental de la UNSA',
    ciudad: 'Arequipa',
    fechaEvento: '2027-05-02T15:30:00-05:00',
    maxButacasComprador: 4,
    zonas: ZONAS_ESTADIO,
  },
];

async function insertarZona(pool: Pool, eventoId: string, zona: ZonaEjemplo): Promise<void> {
  const { rows } = await pool.query<{ id: string }>(
    `INSERT INTO zonas (evento_id, nombre, precio_centimos) VALUES ($1, $2, $3) RETURNING id`,
    [eventoId, zona.nombre, zona.precioCentimos],
  );
  await pool.query(
    `INSERT INTO butacas (zona_id, fila, numero, codigo)
     SELECT $1, f.fila, n, f.fila || '-' || n
     FROM unnest($2::text[]) AS f (fila), generate_series(1, $3::int) AS n`,
    [rows[0].id, FILAS_EJEMPLO, BUTACAS_POR_FILA],
  );
}

async function insertarEvento(pool: Pool, evento: EventoEjemplo): Promise<boolean> {
  const { rows } = await pool.query<{ id: string }>(
    `INSERT INTO eventos (nombre, recinto, ciudad, fecha_evento, max_butacas_comprador, estado)
     VALUES ($1, $2, $3, $4, $5, 'publicado')
     ON CONFLICT (nombre, fecha_evento) DO NOTHING RETURNING id`,
    [evento.nombre, evento.recinto, evento.ciudad, evento.fechaEvento, evento.maxButacasComprador],
  );
  if (rows.length === 0) {
    return false;
  }
  for (const zona of evento.zonas) {
    await insertarZona(pool, rows[0].id, zona);
  }
  return true;
}

export interface ClavesSemilla {
  administrador: string;
  comprador: string;
}

async function insertarUsuarios(pool: Pool, claves: ClavesSemilla): Promise<void> {
  const usuarios = [
    ['admin@pvem.pe', 'Administrador PVEM', claves.administrador, 'administrador'],
    ['comprador@pvem.pe', 'Comprador de prueba', claves.comprador, 'comprador'],
  ];
  for (const [correo, nombre, clave, rol] of usuarios) {
    await pool.query(
      `INSERT INTO usuarios (correo, nombre, hash_clave, rol) VALUES ($1, $2, $3, $4)
       ON CONFLICT (correo) DO NOTHING`,
      [correo, nombre, await generarHashClave(clave), rol],
    );
  }
}

// Idempotente: se puede ejecutar varias veces sin duplicar datos
export async function sembrarDatos(pool: Pool, claves: ClavesSemilla): Promise<number> {
  await insertarUsuarios(pool, claves);
  let nuevos = 0;
  for (const evento of EVENTOS_EJEMPLO) {
    if (await insertarEvento(pool, evento)) {
      nuevos += 1;
    }
  }
  return nuevos;
}
