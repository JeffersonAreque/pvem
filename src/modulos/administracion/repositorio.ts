import type { Consultable } from '../../compartido/baseDatos';
import type { EstadoEvento, NombreZona } from '../catalogo/tipos';
import type { Rol } from './sesiones';

export interface UsuarioGuardado {
  id: string;
  nombre: string;
  rol: Rol;
  hashClave: string;
}

export interface DatosZona {
  nombre: NombreZona;
  precioCentimos: number;
  cantidadFilas: number;
  butacasPorFila: number;
}

export interface DatosEvento {
  nombre: string;
  recinto: string;
  ciudad: string;
  fechaEvento: string;
  maxButacasComprador: number;
  zonas: DatosZona[];
}

export interface CambiosEvento {
  estado?: EstadoEvento;
  maxButacasComprador?: number;
}

export async function buscarUsuarioPorCorreo(
  bd: Consultable,
  correo: string,
): Promise<UsuarioGuardado | null> {
  const { rows } = await bd.query<UsuarioGuardado>(
    `SELECT id::text, nombre, rol, hash_clave AS "hashClave" FROM usuarios WHERE correo = $1`,
    [correo.toLowerCase()],
  );
  return rows[0] ?? null;
}

// Filas nombradas con letras: A, B, C...
export function nombresDeFilas(cantidad: number): string[] {
  return Array.from({ length: cantidad }, (_, i) => String.fromCharCode(65 + i));
}

export async function insertarZonaConButacas(
  bd: Consultable,
  eventoId: string,
  zona: DatosZona,
): Promise<void> {
  const { rows } = await bd.query<{ id: string }>(
    'INSERT INTO zonas (evento_id, nombre, precio_centimos) VALUES ($1, $2, $3) RETURNING id',
    [eventoId, zona.nombre, zona.precioCentimos],
  );
  await bd.query(
    `INSERT INTO butacas (zona_id, fila, numero, codigo)
     SELECT $1, f.fila, n, f.fila || '-' || n
     FROM unnest($2::text[]) AS f (fila), generate_series(1, $3::int) AS n`,
    [rows[0].id, nombresDeFilas(zona.cantidadFilas), zona.butacasPorFila],
  );
}

export async function insertarEvento(
  bd: Consultable,
  datos: DatosEvento,
  estado: EstadoEvento,
): Promise<string | null> {
  const { rows } = await bd.query<{ id: string }>(
    `INSERT INTO eventos (nombre, recinto, ciudad, fecha_evento, max_butacas_comprador, estado)
     VALUES ($1, $2, $3, $4, $5, $6)
     ON CONFLICT (nombre, fecha_evento) DO NOTHING RETURNING id::text`,
    [
      datos.nombre,
      datos.recinto,
      datos.ciudad,
      datos.fechaEvento,
      datos.maxButacasComprador,
      estado,
    ],
  );
  return rows[0]?.id ?? null;
}

export async function actualizarEvento(
  bd: Consultable,
  eventoId: string,
  cambios: CambiosEvento,
): Promise<boolean> {
  const resultado = await bd.query(
    `UPDATE eventos SET estado = COALESCE($2, estado),
       max_butacas_comprador = COALESCE($3, max_butacas_comprador)
     WHERE id = $1`,
    [eventoId, cambios.estado ?? null, cambios.maxButacasComprador ?? null],
  );
  return resultado.rowCount === 1;
}
