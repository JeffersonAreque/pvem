import { readFileSync } from 'node:fs';
import { CUMPLE, leerJson, NO_CUMPLE, NO_EJECUTADO, publicarResumen } from './resumen.mjs';

// Reglas marcadas como FAIL en .zap/rules.tsv
const reglas = readFileSync('.zap/rules.tsv', 'utf8')
  .split('\n')
  .map((linea) => linea.split('\t'))
  .filter((partes) => partes[1] === 'FAIL')
  .map(([id, , descripcion]) => ({ id, descripcion: descripcion.replace(/[()]/g, '') }));

function alertasPorRegla(reporte) {
  const conteo = new Map();
  for (const sitio of reporte?.site ?? []) {
    for (const alerta of sitio.alerts ?? []) {
      conteo.set(alerta.pluginid, (conteo.get(alerta.pluginid) ?? 0) + Number(alerta.count ?? 1));
    }
  }
  return conteo;
}

const baseline = leerJson('reportes/zap/zap-baseline.json');
const api = leerJson('reportes/zap/zap-api.json');
const conteoBaseline = alertasPorRegla(baseline);
const conteoApi = alertasPorRegla(api);

function filaRegla(regla) {
  if (!baseline || !api)
    return ['CS-PRE-03', `ZAP ${regla.id}: ${regla.descripcion}`, 'Sin reporte de ZAP', NO_CUMPLE];
  const total = (conteoBaseline.get(regla.id) ?? 0) + (conteoApi.get(regla.id) ?? 0);
  return [
    'CS-PRE-03',
    `ZAP ${regla.id}: ${regla.descripcion}`,
    `${total} alertas`,
    total === 0 ? CUMPLE : NO_CUMPLE,
  ];
}

function filaAudit() {
  const audit = leerJson('reportes/npm-audit.json');
  const vulnerabilidades = audit?.metadata?.vulnerabilities;
  if (!vulnerabilidades)
    return ['CE-QA-03', 'npm audit: 0 vulnerabilidades críticas', 'Sin reporte', NO_CUMPLE];
  const valor = `${vulnerabilidades.critical} críticas, ${vulnerabilidades.high} altas, ${vulnerabilidades.moderate} moderadas`;
  return [
    'CE-QA-03',
    'npm audit: 0 vulnerabilidades críticas',
    valor,
    vulnerabilidades.critical === 0 ? CUMPLE : NO_CUMPLE,
  ];
}

const filaTurno = [
  'RNF-11',
  'TC_SEG_001: entrar a la reserva con un enlace directo sin turno',
  'La sala de espera y la reserva llegan en v0.2.0',
  NO_EJECUTADO,
];

publicarResumen(
  'Seguridad',
  [filaAudit(), ...reglas.map(filaRegla), filaTurno],
  [
    'ZAP baseline sobre la web y escaneo de la API con la especificación OpenAPI.',
    'Las reglas de cookies (10010, 10054) y CSRF (10202) solo se evalúan si ZAP obtiene una sesión;' +
      ' el escaneo actual no es autenticado, por lo que su "Cumple" no es evidencia suficiente.',
    'RNF-16 (no almacenar tarjetas) se verifica desde v0.2.0, cuando existe el módulo de pago.',
  ],
);
