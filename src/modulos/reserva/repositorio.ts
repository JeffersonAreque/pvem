import type { Consultable } from '../../compartido/baseDatos';

export interface ButacaReservable {
  butacaId: string;
  codigo: string;
  zona: string;
  precioCentimos: number;
  maxButacasComprador: number;
  vendida: boolean;
}

// Solo butacas de eventos publicados; indica tambien si ya tiene entrada emitida
export async function buscarButaca(
  bd: Consultable,
  eventoId: string,
  butacaId: string,
): Promise<ButacaReservable | null> {
  const { rows } = await bd.query<ButacaReservable>(
    `SELECT b.id::text AS "butacaId", b.codigo, z.nombre AS zona,
       z.precio_centimos AS "precioCentimos", e.max_butacas_comprador AS "maxButacasComprador",
       EXISTS (SELECT 1 FROM entradas en WHERE en.butaca_id = b.id) AS vendida
     FROM butacas b
     JOIN zonas z ON z.id = b.zona_id
     JOIN eventos e ON e.id = z.evento_id
     WHERE b.id = $1 AND e.id = $2 AND e.estado = 'publicado'`,
    [butacaId, eventoId],
  );
  return rows[0] ?? null;
}

export interface DetalleButaca {
  butacaId: string;
  codigo: string;
  zona: string;
  precioCentimos: number;
}

export async function detallarButacas(
  bd: Consultable,
  eventoId: string,
  butacaIds: string[],
): Promise<DetalleButaca[]> {
  const { rows } = await bd.query<DetalleButaca>(
    `SELECT b.id::text AS "butacaId", b.codigo, z.nombre AS zona,
       z.precio_centimos AS "precioCentimos"
     FROM butacas b JOIN zonas z ON z.id = b.zona_id
     WHERE b.id = ANY($1::bigint[]) AND z.evento_id = $2
     ORDER BY z.nombre, b.fila, b.numero`,
    [butacaIds, eventoId],
  );
  return rows;
}
