// Utilidades para publicar la tabla de resultados de cada job en GitHub Actions
import { appendFileSync, existsSync, readFileSync } from 'node:fs';

export const CUMPLE = 'Cumple';
export const NO_CUMPLE = 'No cumple';
export const NO_EJECUTADO = 'No ejecutado';

export function leerJson(ruta) {
  return existsSync(ruta) ? JSON.parse(readFileSync(ruta, 'utf8')) : null;
}

export function estadoPaso(resultado) {
  if (resultado === 'success') return CUMPLE;
  if (resultado === 'skipped' || !resultado) return NO_EJECUTADO;
  return NO_CUMPLE;
}

// filas: [criterio, descripcion, valor obtenido, estado]
export function publicarResumen(titulo, filas, notas = []) {
  const lineas = [
    `## ${titulo}`,
    '',
    '| Criterio | Verificación | Resultado | Estado |',
    '|---|---|---|---|',
    ...filas.map((fila) => `| ${fila.join(' | ')} |`),
    '',
    ...notas.map((nota) => `${nota}  `),
    '',
  ];
  const texto = lineas.join('\n');
  if (process.env.GITHUB_STEP_SUMMARY) {
    appendFileSync(process.env.GITHUB_STEP_SUMMARY, texto);
  }
  console.log(texto);
  const falla = filas.some((fila) => fila[3] === NO_CUMPLE);
  process.exitCode = falla ? 1 : 0;
}
