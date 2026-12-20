import { cargarConfiguracion } from '../../src/config';

describe('cargarConfiguracion', () => {
  const entornoOriginal = { ...process.env };

  afterEach(() => {
    process.env = { ...entornoOriginal };
  });

  it('lee las variables de entorno y aplica valores por defecto', () => {
    process.env.DATABASE_URL = 'postgres://x';
    process.env.REDIS_URL = 'redis://x';
    process.env.SECRETO_SESION = 's'.repeat(32);
    delete process.env.PUERTO;

    const config = cargarConfiguracion();

    expect(config.puerto).toBe(3000);
    expect(config.databaseUrl).toBe('postgres://x');
  });

  it('falla si falta una variable obligatoria', () => {
    delete process.env.DATABASE_URL;
    expect(() => cargarConfiguracion()).toThrow('Falta la variable de entorno DATABASE_URL');
  });
});
