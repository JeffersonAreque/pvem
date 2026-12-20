import type { Consultable } from '../../compartido/baseDatos';

export type EstadoPago = 'pendiente' | 'aprobado' | 'rechazado' | 'confirmado' | 'conflicto';

export interface Pago {
  pagoId: string;
  compradorId: string;
  eventoId: string;
  butacas: string[];
  montoCentimos: number;
  estado: EstadoPago;
  ultimosDigitos: string | null;
}

export interface NuevoPago {
  clave: string;
  compradorId: string;
  eventoId: string;
  butacas: string[];
  montoCentimos: number;
}

const COLUMNAS = `id::text AS "pagoId", comprador_id::text AS "compradorId",
  evento_id::text AS "eventoId", butacas::text[] AS butacas,
  monto_centimos AS "montoCentimos", estado, ultimos_digitos AS "ultimosDigitos"`;

// Devuelve null si otra solicitud ya registro un pago con la misma clave
export async function insertarPago(bd: Consultable, pago: NuevoPago): Promise<Pago | null> {
  const { rows } = await bd.query<Pago>(
    `INSERT INTO pagos (clave_idempotencia, comprador_id, evento_id, butacas, monto_centimos)
     VALUES ($1, $2, $3, $4::bigint[], $5)
     ON CONFLICT (clave_idempotencia) DO NOTHING
     RETURNING ${COLUMNAS}`,
    [pago.clave, pago.compradorId, pago.eventoId, pago.butacas, pago.montoCentimos],
  );
  return rows[0] ?? null;
}

export async function buscarPagoPorClave(bd: Consultable, clave: string): Promise<Pago | null> {
  const { rows } = await bd.query<Pago>(
    `SELECT ${COLUMNAS} FROM pagos WHERE clave_idempotencia = $1`,
    [clave],
  );
  return rows[0] ?? null;
}

export async function buscarPago(bd: Consultable, pagoId: string): Promise<Pago | null> {
  const { rows } = await bd.query<Pago>(`SELECT ${COLUMNAS} FROM pagos WHERE id = $1`, [pagoId]);
  return rows[0] ?? null;
}

export interface ResultadoGuardado {
  estado: EstadoPago;
  token: string | null;
  ultimosDigitos: string | null;
}

export async function guardarResultado(
  bd: Consultable,
  pagoId: string,
  resultado: ResultadoGuardado,
): Promise<Pago> {
  const { rows } = await bd.query<Pago>(
    `UPDATE pagos SET estado = $2, token_procesador = $3, ultimos_digitos = $4,
       actualizado_en = now()
     WHERE id = $1 RETURNING ${COLUMNAS}`,
    [pagoId, resultado.estado, resultado.token, resultado.ultimosDigitos],
  );
  return rows[0];
}

export async function cambiarEstado(
  bd: Consultable,
  pagoId: string,
  estado: EstadoPago,
): Promise<void> {
  await bd.query('UPDATE pagos SET estado = $2, actualizado_en = now() WHERE id = $1', [
    pagoId,
    estado,
  ]);
}
