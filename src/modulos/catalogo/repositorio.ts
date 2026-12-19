import type { Consultable } from '../../compartido/baseDatos';
import type { Butaca, DetalleEvento, ResumenEvento, Zona } from './tipos';

const COLUMNAS_RESUMEN = `e.id::text, e.nombre, e.recinto, e.ciudad,
  to_char(e.fecha_evento AT TIME ZONE 'America/Lima', 'YYYY-MM-DD"T"HH24:MI') AS "fechaEvento",
  e.estado, e.max_butacas_comprador AS "maxButacasComprador",
  (SELECT min(z.precio_centimos) FROM zonas z WHERE z.evento_id = e.id) AS "precioDesdeCentimos"`;

export async function listarEventos(
  bd: Consultable,
  soloPublicados: boolean,
): Promise<ResumenEvento[]> {
  const { rows } = await bd.query<ResumenEvento>(
    `SELECT ${COLUMNAS_RESUMEN} FROM eventos e
     WHERE ($1::boolean = false OR e.estado = 'publicado')
     ORDER BY e.fecha_evento`,
    [soloPublicados],
  );
  return rows;
}

async function listarZonas(bd: Consultable, eventoId: string): Promise<Zona[]> {
  // Hasta v0.2.0 no hay reservas: todas las butacas de la zona estan disponibles
  const { rows } = await bd.query<Zona>(
    `SELECT z.id::text, z.nombre, z.precio_centimos AS "precioCentimos",
       count(b.id)::int AS aforo, count(b.id)::int AS "butacasDisponibles"
     FROM zonas z LEFT JOIN butacas b ON b.zona_id = z.id
     WHERE z.evento_id = $1 GROUP BY z.id ORDER BY z.precio_centimos DESC, z.nombre`,
    [eventoId],
  );
  return rows;
}

export async function obtenerEvento(
  bd: Consultable,
  eventoId: string,
): Promise<DetalleEvento | null> {
  const { rows } = await bd.query<DetalleEvento>(
    `SELECT ${COLUMNAS_RESUMEN} FROM eventos e WHERE e.id = $1`,
    [eventoId],
  );
  if (rows.length === 0) {
    return null;
  }
  return { ...rows[0], zonas: await listarZonas(bd, eventoId) };
}

export async function listarButacas(
  bd: Consultable,
  eventoId: string,
  zonaId: string,
): Promise<Butaca[] | null> {
  const zona = await bd.query('SELECT 1 FROM zonas WHERE id = $1 AND evento_id = $2', [
    zonaId,
    eventoId,
  ]);
  if (zona.rowCount === 0) {
    return null;
  }
  const { rows } = await bd.query<Butaca>(
    `SELECT id::text, fila, numero, codigo, 'disponible' AS estado
     FROM butacas WHERE zona_id = $1 ORDER BY fila, numero`,
    [zonaId],
  );
  return rows;
}
