import { readFileSync } from 'node:fs';
import { CUMPLE, leerJson, NO_CUMPLE, publicarResumen } from './resumen.mjs';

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

function filaTurno() {
  const prueba = leerJson('reportes/tc-seg-001.json');
  const verificacion = 'TC_SEG_001: entrar a la reserva con un enlace directo sin turno';
  if (!prueba) return ['RNF-11', verificacion, 'Sin reporte', NO_CUMPLE];
  // Solo cuenta el rechazo del control de turno; un 403 por CSRF no seria evidencia de RNF-11
  const rechazado = prueba.codigoHttp === 403 && /sala de espera/.test(prueba.mensaje ?? '');
  const valor = rechazado
    ? `Acceso rechazado (HTTP 403: ${prueba.mensaje})`
    : `Reserva no rechazada por falta de turno (HTTP ${prueba.codigoHttp})`;
  return ['RNF-11', verificacion, valor, rechazado ? CUMPLE : NO_CUMPLE];
}

function filaTarjetas() {
  const prueba = leerJson('reportes/tc-seg-003.json');
  const verificacion = 'TC_SEG_003: números de tarjeta en base de datos y registros';
  if (!prueba) return ['RNF-16', verificacion, 'Sin reporte', NO_CUMPLE];
  const total = prueba.enBaseDatos + prueba.enRegistros;
  const valida = prueba.estadoCompra === 'confirmado';
  const valor = valida
    ? `${total} coincidencias tras una compra confirmada`
    : `La compra de prueba no se confirmó (${prueba.estadoCompra})`;
  return ['RNF-16', verificacion, valor, valida && total === 0 ? CUMPLE : NO_CUMPLE];
}

publicarResumen(
  'Seguridad',
  [filaAudit(), ...reglas.map(filaRegla), filaTurno(), filaTarjetas()],
  [
    'ZAP baseline sobre la web y escaneo de la API con la especificación OpenAPI.',
    'Las reglas de cookies (10010, 10054) se evalúan sobre la cookie que emite /api/v1/csrf, con' +
      ' los mismos atributos que la de sesión; la regla 10202 revisa los formularios de la web.',
    'TC_SEG_003 compra con la tarjeta de prueba 4111 1111 1111 1111 y la busca en el volcado de' +
      ' PostgreSQL y en los registros de todos los servicios.',
  ],
);
