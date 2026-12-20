import type Redis from 'ioredis';
import type { Pool } from 'pg';
import { ErrorAplicacion } from '../../compartido/errores';
import type { PublicadorCompras } from '../registro/publicador';
import { listarReservas } from '../reserva/servicio';
import {
  ErrorProcesador,
  type ClienteProcesador,
  type DatosTarjeta,
  type ResultadoCobro,
} from './clienteProcesador';
import * as repositorio from './repositorio';
import type { Pago } from './repositorio';

export interface DependenciasPago {
  bd: Pool;
  redis: Redis;
  procesador: ClienteProcesador;
  publicador: PublicadorCompras;
}

export interface SolicitudPago {
  clave: string;
  eventoId: string;
  compradorId: string;
  tarjeta: DatosTarjeta;
}

async function registrarPago(deps: DependenciasPago, solicitud: SolicitudPago): Promise<Pago> {
  const { eventoId, compradorId, clave } = solicitud;
  const { reservas, totalCentimos } = await listarReservas(
    deps.bd,
    deps.redis,
    eventoId,
    compradorId,
  );
  if (reservas.length === 0) {
    throw new ErrorAplicacion(409, 'No tiene reservas vigentes para este evento');
  }
  const butacas = reservas.map((reserva) => reserva.butacaId);
  const nuevo = { clave, compradorId, eventoId, butacas, montoCentimos: totalCentimos };
  // Si un doble clic llego primero, se continua con el pago que ese registro
  return (
    (await repositorio.insertarPago(deps.bd, nuevo)) ??
    (await repositorio.buscarPagoPorClave(deps.bd, clave))!
  );
}

async function cobrar(deps: DependenciasPago, pago: Pago, tarjeta: DatosTarjeta): Promise<Pago> {
  let resultado: ResultadoCobro;
  try {
    // El id del pago es estable entre reintentos: sirve como clave ante el procesador
    resultado = await deps.procesador.cobrar(
      pago.montoCentimos,
      tarjeta,
      `pvem-pago-${pago.pagoId}`,
    );
  } catch (error) {
    if (error instanceof ErrorProcesador) {
      // RNF-07: la reserva se mantiene y el comprador puede reintentar con la misma clave
      return pago;
    }
    throw error;
  }
  const guardado = await repositorio.guardarResultado(deps.bd, pago.pagoId, resultado);
  if (guardado.estado === 'aprobado') {
    await publicar(deps, guardado);
  }
  return guardado;
}

async function publicar(deps: DependenciasPago, pago: Pago): Promise<void> {
  const { pagoId, eventoId, compradorId, butacas } = pago;
  await deps.publicador.publicarCompra({ pagoId, eventoId, compradorId, butacas });
}

// RNF-08: la clave de idempotencia identifica la compra; repetirla nunca cobra dos veces
export async function pagarReservas(
  deps: DependenciasPago,
  solicitud: SolicitudPago,
): Promise<Pago> {
  const existente = await repositorio.buscarPagoPorClave(deps.bd, solicitud.clave);
  if (existente !== null && existente.compradorId !== solicitud.compradorId) {
    throw new ErrorAplicacion(409, 'La clave de pago ya fue usada');
  }
  if (existente?.estado === 'aprobado') {
    // Aprobado pero sin confirmar: se vuelve a publicar; el registro es idempotente
    await publicar(deps, existente);
    return existente;
  }
  if (existente !== null && existente.estado !== 'pendiente') {
    return existente;
  }
  const pago = existente ?? (await registrarPago(deps, solicitud));
  return cobrar(deps, pago, solicitud.tarjeta);
}

export async function consultarPago(bd: Pool, pagoId: string, compradorId: string) {
  const pago = await repositorio.buscarPago(bd, pagoId);
  if (pago === null || pago.compradorId !== compradorId) {
    throw new ErrorAplicacion(404, 'Pago no encontrado');
  }
  return pago;
}
