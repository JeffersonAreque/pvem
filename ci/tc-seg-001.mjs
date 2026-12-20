// TC_SEG_001 (RNF-11): entrar a la reserva con un enlace directo, sin turno de la sala de espera.
// Resultado esperado: acceso rechazado (403).
import { mkdirSync, writeFileSync } from 'node:fs';
import { butacaLibre, iniciarSesion, pedir } from './cliente-api.mjs';

const cookie = await iniciarSesion('comprador@pvem.pe', process.env.CLAVE_COMPRADOR);
const { eventoId, butacaId, codigo } = await butacaLibre(
  'Clásico del Sur: Melgar contra Cienciano',
  'Norte',
);
// Sin pasar por la cola y sin cabecera X-Turno
const { codigo: http, cuerpo } = await pedir('/api/v1/reservas', {
  method: 'POST',
  headers: { cookie },
  body: JSON.stringify({ eventoId, butacaId }),
});
mkdirSync('reportes', { recursive: true });
writeFileSync(
  'reportes/tc-seg-001.json',
  JSON.stringify({ butaca: codigo, codigoHttp: http, mensaje: cuerpo.error ?? '' }),
);
console.log(
  `TC_SEG_001: reserva de ${codigo} sin turno respondio HTTP ${http} (${cuerpo.error ?? ''})`,
);
