import type { Pool } from 'pg';
import {
  insertarEvento,
  insertarZonaConButacas,
  type DatosEvento,
  type DatosZona,
} from '../modulos/administracion/repositorio';
import type { NombreZona } from '../modulos/catalogo/tipos';
import { generarHashClave } from './contrasena';

// Cada zona tiene filas A a J con 20 butacas: 200 por zona; B-12 existe en todas
function zona(nombre: NombreZona, precioCentimos: number): DatosZona {
  return { nombre, precioCentimos, cantidadFilas: 10, butacasPorFila: 20 };
}

// Precios en centimos de las cuatro zonas
function zonas(occidente: number, oriente: number, norte: number, sur: number): DatosZona[] {
  return [
    zona('Occidente', occidente),
    zona('Oriente', oriente),
    zona('Norte', norte),
    zona('Sur', sur),
  ];
}

const ZONAS_ESTADIO: DatosZona[] = [
  zona('Occidente', 25000),
  zona('Oriente', 18000),
  zona('Norte', 9000),
  zona('Sur', 9000),
];

export const EVENTOS_EJEMPLO: DatosEvento[] = [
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
    recinto: 'Coliseo Eduardo Dibós',
    ciudad: 'Lima',
    fechaEvento: '2027-04-10T18:00:00-05:00',
    maxButacasComprador: 6,
    zonas: [
      zona('Occidente', 12000),
      zona('Oriente', 8000),
      zona('Norte', 4500),
      zona('Sur', 4500),
    ],
  },
  {
    nombre: 'Clásico del Sur: Melgar contra Cienciano',
    recinto: 'Estadio Monumental de la UNSA',
    ciudad: 'Arequipa',
    fechaEvento: '2027-05-02T15:30:00-05:00',
    maxButacasComprador: 4,
    zonas: ZONAS_ESTADIO,
  },
  {
    nombre: 'Noche de Cumbia Amazónica',
    recinto: 'Coliseo Municipal',
    ciudad: 'Puerto Maldonado',
    fechaEvento: '2027-05-15T21:00:00-05:00',
    maxButacasComprador: 4,
    zonas: [zona('Occidente', 8000), zona('Oriente', 6000), zona('Norte', 3500), zona('Sur', 3500)],
  },
  {
    nombre: 'El Lago de los Cisnes · Ballet Nacional',
    recinto: 'Gran Teatro Nacional',
    ciudad: 'Lima',
    fechaEvento: '2027-06-05T19:30:00-05:00',
    maxButacasComprador: 4,
    zonas: [
      zona('Occidente', 15000),
      zona('Oriente', 11000),
      zona('Norte', 6000),
      zona('Sur', 6000),
    ],
  },
  {
    nombre: 'Gran Noche de Stand-up',
    recinto: 'Teatro Municipal',
    ciudad: 'Arequipa',
    fechaEvento: '2027-06-19T20:00:00-05:00',
    maxButacasComprador: 4,
    zonas: [zona('Occidente', 9000), zona('Oriente', 7000), zona('Norte', 4000), zona('Sur', 4000)],
  },
  {
    nombre: 'Superclásico del Fútbol Peruano',
    recinto: 'Estadio Nacional',
    ciudad: 'Lima',
    fechaEvento: '2027-07-24T20:00:00-05:00',
    maxButacasComprador: 4,
    zonas: zonas(28000, 20000, 9000, 9000),
  },
  {
    nombre: 'Gala de Marinera Norteña',
    recinto: 'Coliseo Gran Chimú',
    ciudad: 'Trujillo',
    fechaEvento: '2027-01-30T19:00:00-05:00',
    maxButacasComprador: 4,
    zonas: zonas(9000, 7000, 4000, 4000),
  },
  {
    nombre: 'La Casa de Bernarda Alba',
    recinto: 'Teatro La Plaza',
    ciudad: 'Lima',
    fechaEvento: '2027-03-12T20:00:00-05:00',
    maxButacasComprador: 4,
    zonas: zonas(11000, 8500, 5000, 5000),
  },
  {
    nombre: 'Festival Amazónico de Música',
    recinto: 'Plaza de Armas',
    ciudad: 'Puerto Maldonado',
    fechaEvento: '2027-06-26T18:00:00-05:00',
    maxButacasComprador: 4,
    zonas: zonas(6000, 4500, 2500, 2500),
  },
  {
    nombre: 'Noche de Salsa del Callao',
    recinto: 'Explanada del Callao',
    ciudad: 'Callao',
    fechaEvento: '2027-08-14T21:00:00-05:00',
    maxButacasComprador: 4,
    zonas: zonas(12000, 9000, 5000, 5000),
  },
  {
    nombre: 'Concierto Sinfónico de Fiestas Patrias',
    recinto: 'Gran Teatro Nacional',
    ciudad: 'Lima',
    fechaEvento: '2027-07-27T19:30:00-05:00',
    maxButacasComprador: 4,
    zonas: zonas(13000, 9500, 4500, 4500),
  },
];

async function sembrarEvento(pool: Pool, evento: DatosEvento): Promise<boolean> {
  const eventoId = await insertarEvento(pool, evento, 'publicado');
  if (eventoId === null) {
    return false;
  }
  for (const datosZona of evento.zonas) {
    await insertarZonaConButacas(pool, eventoId, datosZona);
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

// Compradores para las pruebas de carga (TC_RES_001 y carga de apertura): carga0001@pvem.pe ...
// Comparten clave, asi que el hash se calcula una sola vez. Idempotente.
export async function sembrarCompradoresCarga(
  pool: Pool,
  clave: string,
  cantidad: number,
): Promise<number> {
  const { rowCount } = await pool.query(
    `INSERT INTO usuarios (correo, nombre, hash_clave, rol)
     SELECT format('carga%s@pvem.pe', lpad(n::text, 4, '0')),
       format('Comprador de carga %s', n), $1, 'comprador'
     FROM generate_series(1, $2::int) AS n
     ON CONFLICT (correo) DO NOTHING`,
    [await generarHashClave(clave), cantidad],
  );
  return rowCount ?? 0;
}

// Idempotente: se puede ejecutar varias veces sin duplicar datos
export async function sembrarDatos(pool: Pool, claves: ClavesSemilla): Promise<number> {
  await insertarUsuarios(pool, claves);
  let nuevos = 0;
  for (const evento of EVENTOS_EJEMPLO) {
    if (await sembrarEvento(pool, evento)) {
      nuevos += 1;
    }
  }
  return nuevos;
}
