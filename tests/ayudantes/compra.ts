import type { FastifyInstance } from 'fastify';
import type { Pool } from 'pg';
import { turnoPara } from './turno';

export const TARJETA_APROBADA = { numero: '4111111111111111', vencimiento: '12/29', cvv: '123' };
export const TARJETA_SIN_FONDOS = { numero: '4000000000000002', vencimiento: '12/29', cvv: '123' };

export async function butacasDeOccidente(pool: Pool, evento: string, cantidad: number) {
  const { rows } = await pool.query<{ eventoId: string; butacaId: string }>(
    `SELECT e.id::text AS "eventoId", b.id::text AS "butacaId"
     FROM eventos e JOIN zonas z ON z.evento_id = e.id JOIN butacas b ON b.zona_id = z.id
     WHERE e.nombre = $1 AND z.nombre = 'Occidente' ORDER BY b.fila, b.numero LIMIT $2`,
    [evento, cantidad],
  );
  return rows;
}

export async function reservar(
  app: FastifyInstance,
  cookie: string,
  eventoId: string,
  butacaId: string,
) {
  return app.inject({
    method: 'POST',
    url: '/api/v1/reservas',
    headers: { cookie, 'x-turno': await turnoPara(app, cookie, eventoId) },
    payload: { eventoId, butacaId },
  });
}

export function pagar(
  app: FastifyInstance,
  cookie: string,
  eventoId: string,
  clave: string,
  tarjeta = TARJETA_APROBADA,
) {
  return app.inject({
    method: 'POST',
    url: '/api/v1/pagos',
    headers: { cookie, 'idempotency-key': clave },
    payload: { eventoId, tarjeta },
  });
}
