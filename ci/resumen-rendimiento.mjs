import { CUMPLE, leerJson, NO_CUMPLE, NO_EJECUTADO, publicarResumen } from './resumen.mjs';

const UMBRAL_P95_MS = 300;
const UMBRAL_ERROR = 0.001;
const k6 = leerJson('reportes/k6/k6-catalogo.json');

function filasCatalogo() {
  if (!k6) {
    return [
      [
        'RNF-01 / RNF-02',
        'Carga provisional del catálogo (100 VU)',
        'Sin reporte de k6',
        NO_CUMPLE,
      ],
    ];
  }
  const p95 = k6.metrics.http_req_duration['p(95)'];
  const error = k6.metrics.http_req_failed.value;
  const solicitudes = k6.metrics.http_reqs.count;
  return [
    [
      'RNF-02',
      `GET /api/v1/eventos, 100 VU: p95 ≤ ${UMBRAL_P95_MS} ms`,
      `${p95.toFixed(2)} ms`,
      p95 <= UMBRAL_P95_MS ? CUMPLE : NO_CUMPLE,
    ],
    [
      'RNF-01',
      'GET /api/v1/eventos, 100 VU: tasa de error < 0,1 %',
      `${(error * 100).toFixed(3)} % de ${solicitudes} solicitudes`,
      error < UMBRAL_ERROR ? CUMPLE : NO_CUMPLE,
    ],
  ];
}

publicarResumen(
  'Eficiencia de desempeño',
  [
    ...filasCatalogo(),
    [
      'RNF-03',
      'TC_RES_001: 1 000 solicitudes simultáneas por la butaca B-12 de Occidente',
      'La reserva llega en v0.2.0',
      NO_EJECUTADO,
    ],
    [
      'RNF-01 / RNF-02',
      'Carga de apertura sobre la reserva (100 VU)',
      'La reserva llega en v0.2.0',
      NO_EJECUTADO,
    ],
  ],
  ['Carga escalada al prototipo según la recomendación 2 del SQP.'],
);
