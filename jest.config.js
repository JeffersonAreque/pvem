/** @type {import('jest').Config} */
module.exports = {
  transform: {
    '^.+\\.[tj]s$': ['ts-jest', { tsconfig: { allowJs: true, isolatedModules: true } }],
  },
  // cookie@2 (dependencia de Fastify) solo se publica como ESM
  transformIgnorePatterns: ['/node_modules/(?!cookie/)'],
  testEnvironment: 'node',
  roots: ['<rootDir>/tests'],
  collectCoverageFrom: ['src/**/*.ts', '!src/servidor.ts', '!src/scripts/**'],
  coverageReporters: ['text-summary', 'lcov', 'json-summary'],
  // CE-QA-02: en v0.1.0 solo aplica el 70 % global; los umbrales de 85 %
  // para src/modulos/reserva y src/modulos/pago se agregan en v0.2.0.
  coverageThreshold: {
    global: { branches: 70, lines: 70 },
  },
};
