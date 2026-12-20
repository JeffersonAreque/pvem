import { CUMPLE, leerJson, NO_CUMPLE, publicarResumen } from './resumen.mjs';

const UMBRAL_P95_MS = 300;
const UMBRAL_ERROR = 0.001;
const concurrencia = leerJson('reportes/k6/k6-tc-res-001.json');
const apertura = leerJson('reportes/k6/k6-carga-apertura.json');

function contador(reporte, nombre) {
  return reporte.metrics[nombre]?.count ?? 0;
}

function filaConcurrencia() {
  const verificacion = 'TC_RES_001: 1 000 solicitudes simultáneas por la butaca B-12 de Occidente';
  if (!concurrencia) return ['RNF-03', verificacion, 'Sin reporte de k6', NO_CUMPLE];
  const exitosas = contador(concurrencia, 'reservas_exitosas');
  const rechazadas = contador(concurrencia, 'reservas_rechazadas');
  const errores = contador(concurrencia, 'errores_servidor');
  const valor = `${exitosas} exitosas, ${rechazadas} rechazos, ${errores} errores de servidor`;
  const cumple = exitosas === 1 && rechazadas === 999 && errores === 0;
  return ['RNF-03', verificacion, valor, cumple ? CUMPLE : NO_CUMPLE];
}

function filasApertura() {
  const titulo = 'Carga de apertura (100 VU, 30 s)';
  if (!apertura) {
    return [['RNF-01 / RNF-02', titulo, 'Sin reporte de k6', NO_CUMPLE]];
  }
  const p95 = apertura.metrics['http_req_duration{nombre:reserva}']['p(95)'];
  const fallidas = apertura.metrics['http_req_failed{fase:carga}'];
  const error = fallidas.value;
  const solicitudes = fallidas.passes + fallidas.fails;
  const exitosas = contador(apertura, 'reservas_exitosas');
  const inesperadas = contador(apertura, 'respuestas_inesperadas');
  // Sin reservas medidas los umbrales se cumplen en vacio: no es evidencia de RNF-01 ni RNF-02
  const midio = solicitudes > 0 && exitosas > 0;
  return [
    [
      'RNF-02',
      `${titulo}: p95 de la reserva ≤ ${UMBRAL_P95_MS} ms`,
      midio ? `${p95.toFixed(2)} ms` : 'Sin reservas medidas',
      midio && p95 <= UMBRAL_P95_MS ? CUMPLE : NO_CUMPLE,
    ],
    [
      'RNF-01',
      `${titulo}: tasa de error de servidor < 0,1 %`,
      `${(error * 100).toFixed(3)} % de ${solicitudes} solicitudes;` +
        ` ${exitosas} reservas, ${inesperadas} respuestas inesperadas`,
      midio && error < UMBRAL_ERROR && inesperadas === 0 ? CUMPLE : NO_CUMPLE,
    ],
  ];
}

publicarResumen(
  'Eficiencia de desempeño',
  [filaConcurrencia(), ...filasApertura()],
  [
    'Carga escalada al prototipo según la recomendación 2 del SQP.',
    'En la carga de apertura cada comprador consulta el evento y reserva una butaca al azar;' +
      ' un rechazo 409 (butaca tomada o máximo alcanzado) es una respuesta válida, no un error.',
  ],
);
