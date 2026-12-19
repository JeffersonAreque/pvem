import { randomBytes, scrypt as scryptCallback, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';

const scrypt = promisify(scryptCallback) as (
  clave: string,
  sal: Buffer,
  longitud: number,
) => Promise<Buffer>;

const LONGITUD_DERIVADA = 64;
const ALGORITMO = 'scrypt';

export async function generarHashClave(clave: string): Promise<string> {
  const sal = randomBytes(16);
  const derivada = await scrypt(clave, sal, LONGITUD_DERIVADA);
  return `${ALGORITMO}$${sal.toString('hex')}$${derivada.toString('hex')}`;
}

export async function verificarClave(clave: string, hashGuardado: string): Promise<boolean> {
  const [algoritmo, salHex, derivadaHex] = hashGuardado.split('$');
  if (algoritmo !== ALGORITMO || !salHex || !derivadaHex) {
    return false;
  }
  const esperada = Buffer.from(derivadaHex, 'hex');
  const obtenida = await scrypt(clave, Buffer.from(salHex, 'hex'), esperada.length);
  // Comparacion en tiempo constante para no filtrar informacion por temporizacion
  return timingSafeEqual(esperada, obtenida);
}
