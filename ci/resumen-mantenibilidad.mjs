import {
  CUMPLE,
  estadoPaso,
  leerJson,
  NO_CUMPLE,
  NO_EJECUTADO,
  publicarResumen,
} from './resumen.mjs';

const UMBRAL_RAMAS = 70;
const UMBRAL_CRITICOS = 85;
const jest = leerJson('reportes/jest.json');
const cobertura = leerJson('coverage/coverage-summary.json');
const pasos = process.env;

function filaPruebas() {
  if (!jest)
    return ['CE-QA-01', 'Pruebas unitarias e integración (100 % aprobadas)', '-', NO_CUMPLE];
  const valor = `${jest.numPassedTests} de ${jest.numTotalTests} aprobadas`;
  const estado = jest.numFailedTests === 0 && jest.numTotalTests > 0 ? CUMPLE : NO_CUMPLE;
  return ['CE-QA-01', 'Pruebas unitarias e integración (100 % aprobadas)', valor, estado];
}

function filaCobertura() {
  if (!cobertura)
    return ['CE-QA-02', `Cobertura de ramas global ≥ ${UMBRAL_RAMAS} %`, '-', NO_CUMPLE];
  const ramas = cobertura.total.branches.pct;
  const estado = ramas >= UMBRAL_RAMAS ? CUMPLE : NO_CUMPLE;
  return ['CE-QA-02', `Cobertura de ramas global ≥ ${UMBRAL_RAMAS} %`, `${ramas} %`, estado];
}

// Agrega la cobertura de ramas de todos los archivos de un modulo
function ramasDeModulo(modulo) {
  let cubiertas = 0;
  let total = 0;
  for (const [archivo, medidas] of Object.entries(cobertura ?? {})) {
    if (archivo.replaceAll('\\', '/').includes(`/src/modulos/${modulo}/`)) {
      cubiertas += medidas.branches.covered;
      total += medidas.branches.total;
    }
  }
  return total === 0 ? null : (100 * cubiertas) / total;
}

function filaCritico(modulo) {
  const verificacion = `Cobertura de ramas ≥ ${UMBRAL_CRITICOS} % en src/modulos/${modulo}`;
  const ramas = ramasDeModulo(modulo);
  if (ramas === null) return ['CE-QA-02', verificacion, 'Sin datos de cobertura', NO_CUMPLE];
  const estado = ramas >= UMBRAL_CRITICOS ? CUMPLE : NO_CUMPLE;
  return ['CE-QA-02', verificacion, `${ramas.toFixed(2)} %`, estado];
}

function filaSonar() {
  const estado = estadoPaso(pasos.PASO_SONAR);
  const valor =
    estado === NO_EJECUTADO ? 'Falta el secreto SONAR_TOKEN' : 'Quality gate de SonarQube Cloud';
  return ['CE-QA-03', 'Análisis estático con SonarQube Cloud', valor, estado];
}

publicarResumen(
  'Mantenibilidad (capacidad de prueba y modificabilidad)',
  [
    ['CE-QA-01', 'Compilación y verificación de tipos', 'tsc', estadoPaso(pasos.PASO_TIPOS)],
    [
      'CE-QA-01',
      'Lint y formato (ESLint, Prettier)',
      'funciones ≤ 30 líneas, complejidad ≤ 10',
      estadoPaso(pasos.PASO_LINT),
    ],
    filaPruebas(),
    filaCobertura(),
    filaCritico('reserva'),
    filaCritico('pago'),
    filaSonar(),
    [
      'E2E',
      'Flujo básico con Playwright',
      'catálogo, inicio de sesión y compra hasta la entrada',
      estadoPaso(pasos.PASO_E2E),
    ],
  ],
  ['Reportes completos en los artefactos del job (cobertura lcov, Jest y Playwright).'],
);
