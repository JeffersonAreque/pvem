import { randomBytes } from 'node:crypto';
import type Redis from 'ioredis';
import type { Pool } from 'pg';
import { enTransaccion } from '../../compartido/baseDatos';
import { salirCola } from '../espera/servicio';
import { liberarReservas } from '../reserva/servicio';
import type { CompraAprobada } from './publicador';

export type ResultadoRegistro = 'confirmado' | 'conflicto' | 'omitido';

const VIOLACION_UNICIDAD = '23505';

function esViolacionUnicidad(error: unknown): boolean {
  return (error as { code?: string }).code === VIOLACION_UNICIDAD;
}

async function emitirEntradas(bd: Pool, compra: CompraAprobada): Promise<boolean> {
  return enTransaccion(bd, async (cliente) => {
    // Bloquea el pago: si el mensaje llega dos veces, la segunda lectura ya no esta aprobada
    const { rows } = await cliente.query<{ estado: string }>(
      'SELECT estado FROM pagos WHERE id = $1 FOR UPDATE',
      [compra.pagoId],
    );
    if (rows[0]?.estado !== 'aprobado') {
      return false;
    }
    const codigos = compra.butacas.map(() => randomBytes(16).toString('hex'));
    await cliente.query(
      `INSERT INTO entradas (evento_id, butaca_id, pago_id, comprador_id, codigo)
       SELECT $1, butaca, $2, $3, codigo
       FROM unnest($4::bigint[], $5::text[]) AS t (butaca, codigo)`,
      [compra.eventoId, compra.pagoId, compra.compradorId, compra.butacas, codigos],
    );
    await cliente.query(
      `UPDATE pagos SET estado = 'confirmado', actualizado_en = now()
      WHERE id = $1`,
      [compra.pagoId],
    );
    return true;
  });
}

// Guarda la compra y emite las entradas. Si una butaca ya tiene entrada, la restriccion
// UNIQUE (evento_id, butaca_id) lo impide y el pago queda en conflicto para su devolucion.
export async function registrarCompra(
  bd: Pool,
  redis: Redis,
  compra: CompraAprobada,
): Promise<ResultadoRegistro> {
  try {
    if (!(await emitirEntradas(bd, compra))) {
      return 'omitido';
    }
  } catch (error) {
    if (!esViolacionUnicidad(error)) {
      throw error;
    }
    await bd.query(`UPDATE pagos SET estado = 'conflicto', actualizado_en = now() WHERE id = $1`, [
      compra.pagoId,
    ]);
    return 'conflicto';
  }
  await liberarReservas(redis, compra.eventoId, compra.compradorId, compra.butacas);
  await salirCola(redis, compra.eventoId, compra.compradorId);
  return 'confirmado';
}
