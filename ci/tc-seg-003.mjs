// TC_SEG_003 (RNF-16): compra con una tarjeta de prueba y busqueda de su numero completo
// en la base de datos y en los registros de todos los servicios. Resultado esperado: 0 coincidencias.
import { execSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { mkdirSync, writeFileSync } from 'node:fs';
import { setTimeout as esperar } from 'node:timers/promises';
import { butacaLibre, iniciarSesion, pedir } from './cliente-api.mjs';

const TARJETA = { numero: '4111111111111111', vencimiento: '12/29', cvv: '123' };

async function comprar() {
  const cookie = await iniciarSesion('comprador@pvem.pe', process.env.CLAVE_COMPRADOR);
  const { eventoId, butacaId } = await butacaLibre(
    'Clásico del Sur: Melgar contra Cienciano',
    'Sur',
  );
  const { cuerpo: cola } = await pedir(`/api/v1/eventos/${eventoId}/cola`, {
    method: 'POST',
    headers: { cookie },
  });
  const cabeceras = { cookie, 'x-turno': cola.turno ?? '' };
  await pedir('/api/v1/reservas', {
    method: 'POST',
    headers: cabeceras,
    body: JSON.stringify({ eventoId, butacaId }),
  });
  const { cuerpo: pago } = await pedir('/api/v1/pagos', {
    method: 'POST',
    headers: { ...cabeceras, 'idempotency-key': randomUUID() },
    body: JSON.stringify({ eventoId, tarjeta: TARJETA }),
  });
  for (let intento = 0; intento < 40 && pago.pagoId; intento += 1) {
    const { cuerpo } = await pedir(`/api/v1/pagos/${pago.pagoId}`, { headers: { cookie } });
    if (cuerpo.estado === 'confirmado') return 'confirmado';
    await esperar(500);
  }
  return pago.estado ?? 'sin pago';
}

function contar(comando) {
  // El volcado y los registros se revisan en memoria: no se guardan como artefacto
  const texto = execSync(comando, { maxBuffer: 256 * 1024 * 1024 }).toString();
  return texto.split(TARJETA.numero).length - 1;
}

const estadoCompra = await comprar();
const enBaseDatos = contar('docker compose exec -T postgres pg_dump -U pvem pvem');
const enRegistros = contar('docker compose logs --no-color');
mkdirSync('reportes', { recursive: true });
writeFileSync(
  'reportes/tc-seg-003.json',
  JSON.stringify({ estadoCompra, enBaseDatos, enRegistros }),
);
console.log(
  `TC_SEG_003: compra ${estadoCompra}; coincidencias en BD ${enBaseDatos}, en registros ${enRegistros}`,
);
