import {
  CUMPLE,
  estadoPaso,
  leerJson,
  NO_CUMPLE,
  NO_EJECUTADO,
  publicarResumen,
} from './resumen.mjs';

const UMBRAL_RAMAS = 70;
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
    [
      'CE-QA-02',
      'Cobertura de ramas ≥ 85 % en reserva y pago',
      'Los módulos llegan en v0.2.0',
      NO_EJECUTADO,
    ],
    filaSonar(),
    [
      'E2E',
      'Flujo básico con Playwright',
      'catálogo e inicio de sesión',
      estadoPaso(pasos.PASO_E2E),
    ],
  ],
  ['Reportes completos en los artefactos del job (cobertura lcov, Jest y Playwright).'],
);
