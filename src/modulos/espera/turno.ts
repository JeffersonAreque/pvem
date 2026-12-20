import { createHmac, timingSafeEqual } from 'node:crypto';

export interface DatosTurno {
  eventoId: string;
  compradorId: string;
  // Instante de expiracion en milisegundos desde la epoca
  expira: number;
}

function firmar(secreto: string, carga: string): string {
  // Prefijo propio para que una firma de turno no sirva como firma de otra cosa
  return createHmac('sha256', secreto).update(`turno.${carga}`).digest('base64url');
}

export function firmarTurno(secreto: string, datos: DatosTurno): string {
  const carga = Buffer.from(JSON.stringify(datos)).toString('base64url');
  return `${carga}.${firmar(secreto, carga)}`;
}

function leerCarga(carga: string): DatosTurno | null {
  try {
    const datos = JSON.parse(Buffer.from(carga, 'base64url').toString('utf8')) as DatosTurno;
    return typeof datos.expira === 'number' ? datos : null;
  } catch {
    return null;
  }
}

// Devuelve los datos solo si la firma es valida, el turno no vencio y es del evento pedido
export function verificarTurno(
  secreto: string,
  token: string,
  eventoId: string,
  ahora = Date.now(),
): DatosTurno | null {
  const [carga, firma] = token.split('.');
  if (!carga || !firma) {
    return null;
  }
  const esperada = Buffer.from(firmar(secreto, carga));
  const recibida = Buffer.from(firma);
  if (esperada.length !== recibida.length || !timingSafeEqual(esperada, recibida)) {
    return null;
  }
  const datos = leerCarga(carga);
  return datos !== null && datos.eventoId === eventoId && datos.expira > ahora ? datos : null;
}
