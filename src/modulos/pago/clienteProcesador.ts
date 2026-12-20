import { CircuitoProcesador } from './circuito';

// RNF-07: tiempo limite de 10 s por llamada
export const TIEMPO_LIMITE_MS = 10_000;

export interface DatosTarjeta {
  numero: string;
  vencimiento: string;
  cvv: string;
}

export interface ResultadoCobro {
  estado: 'aprobado' | 'rechazado';
  token: string | null;
  ultimosDigitos: string;
  motivo?: string;
}

export interface ClienteProcesador {
  cobrar(montoCentimos: number, tarjeta: DatosTarjeta, clave: string): Promise<ResultadoCobro>;
}

// Falla transitoria: el procesador no respondio a tiempo, respondio 5xx o el circuito esta abierto
export class ErrorProcesador extends Error {}

export interface OpcionesCliente {
  tiempoLimiteMs?: number;
  reintentos?: number;
  circuito?: CircuitoProcesador;
}

async function llamar(
  url: string,
  cuerpo: string,
  clave: string,
  tiempoLimiteMs: number,
): Promise<ResultadoCobro> {
  let respuesta: Response;
  try {
    respuesta = await fetch(`${url}/v1/cobros`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'idempotency-key': clave },
      body: cuerpo,
      signal: AbortSignal.timeout(tiempoLimiteMs),
    });
  } catch {
    // No se propaga el error original: podria incluir el cuerpo con la tarjeta
    throw new ErrorProcesador('El procesador no respondio a tiempo');
  }
  if (!respuesta.ok) {
    throw new ErrorProcesador(`El procesador respondio ${respuesta.status}`);
  }
  return (await respuesta.json()) as ResultadoCobro;
}

export function crearClienteProcesador(url: string, opciones: OpcionesCliente = {}) {
  const tiempoLimiteMs = opciones.tiempoLimiteMs ?? TIEMPO_LIMITE_MS;
  const reintentos = opciones.reintentos ?? 1;
  const circuito = opciones.circuito ?? new CircuitoProcesador();
  const cliente: ClienteProcesador = {
    async cobrar(montoCentimos, tarjeta, clave) {
      if (!circuito.permiteLlamar()) {
        throw new ErrorProcesador('Procesador no disponible por fallas recientes');
      }
      const cuerpo = JSON.stringify({ montoCentimos, tarjeta });
      for (let intento = 0; intento <= reintentos; intento += 1) {
        try {
          const resultado = await llamar(url, cuerpo, clave, tiempoLimiteMs);
          circuito.registrarExito();
          return resultado;
        } catch {
          // Reintento seguro: la misma clave de idempotencia evita un segundo cobro (RNF-08)
        }
      }
      circuito.registrarFallo();
      throw new ErrorProcesador('El procesador no esta disponible');
    },
  };
  return cliente;
}
