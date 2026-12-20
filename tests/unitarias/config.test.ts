import { cargarConfiguracion, leerProxy } from '../../src/config';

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

describe('leerProxy (CONFIAR_PROXY)', () => {
  it('sin proxy no confia en X-Forwarded-For', () => {
    expect(leerProxy('false')).toBe(false);
    expect(leerProxy('  ')).toBe(false);
  });

  it('acepta la IP o el CIDR del proxy', () => {
    expect(leerProxy('172.18.0.0/16')).toBe('172.18.0.0/16');
    expect(leerProxy(' 10.0.0.5,10.0.0.6 ')).toBe('10.0.0.5,10.0.0.6');
  });

  it('rechaza confiar en cualquier origen', () => {
    expect(() => leerProxy('true')).toThrow(/IP o el CIDR/);
    expect(() => leerProxy('*')).toThrow(/IP o el CIDR/);
  });
});
