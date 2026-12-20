/** @type {import('jest').Config} */
module.exports = {
  // En las pruebas se compila a CommonJS clasico: convierte los import() dinamicos
  // de algunas dependencias de Fastify en require(), que Jest si puede resolver
  transform: {
    '^.+\\.[tj]s$': [
      'ts-jest',
      {
        tsconfig: {
          allowJs: true,
          isolatedModules: true,
          module: 'commonjs',
          moduleResolution: 'node10',
          ignoreDeprecations: '6.0',
        },
      },
    ],
  },
  // Dependencias de Fastify que se publican como ESM o usan import() dinamico
  transformIgnorePatterns: ['/node_modules/(?!(cookie|content-disposition|@fastify/cookie)/)'],
  testEnvironment: 'node',
  roots: ['<rootDir>/tests'],
  collectCoverageFrom: ['src/**/*.ts', '!src/**/servidor.ts', '!src/scripts/**'],
  coverageReporters: ['text-summary', 'lcov', 'json-summary'],
  // CE-QA-02: 85 % de ramas en reserva y pago (RNF-14) y 70 % en el resto
  coverageThreshold: {
    global: { branches: 70, lines: 70 },
    './src/modulos/reserva/': { branches: 85 },
    './src/modulos/pago/': { branches: 85 },
  },
};
