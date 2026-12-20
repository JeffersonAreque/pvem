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

const CRITICOS = ['reserva', 'pago'];

function esCritico(archivo) {
  return CRITICOS.some((modulo) => archivo.includes(`/src/modulos/${modulo}/`));
}

// Agrega la cobertura de ramas de los archivos que cumplen la condicion
function ramasDonde(condicion) {
  let cubiertas = 0;
  let total = 0;
  for (const [archivo, medidas] of Object.entries(cobertura ?? {})) {
    if (archivo !== 'total' && condicion(archivo.replaceAll('\\', '/'))) {
      cubiertas += medidas.branches.covered;
      total += medidas.branches.total;
    }
  }
  return total === 0 ? null : (100 * cubiertas) / total;
}

// CE-QA-02 pide 70 % en el resto del codigo: es lo que evalua el umbral global de Jest,
// que no cuenta los archivos con umbral propio
function filaCobertura() {
  const verificacion = `Cobertura de ramas ≥ ${UMBRAL_RAMAS} % en el resto (sin reserva ni pago)`;
  const ramas = ramasDonde((archivo) => !esCritico(archivo));
  if (ramas === null) return ['CE-QA-02', verificacion, 'Sin datos de cobertura', NO_CUMPLE];
  const estado = ramas >= UMBRAL_RAMAS ? CUMPLE : NO_CUMPLE;
  const total = cobertura.total.branches.pct;
  return ['CE-QA-02', verificacion, `${ramas.toFixed(2)} % (total ${total} %)`, estado];
}

function filaCritico(modulo) {
  const verificacion = `Cobertura de ramas ≥ ${UMBRAL_CRITICOS} % en src/modulos/${modulo}`;
  const ramas = ramasDonde((archivo) => archivo.includes(`/src/modulos/${modulo}/`));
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
    ...CRITICOS.map(filaCritico),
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
