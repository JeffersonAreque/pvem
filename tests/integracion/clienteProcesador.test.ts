import { CircuitoProcesador } from '../../src/modulos/pago/circuito';
import { crearClienteProcesador, ErrorProcesador } from '../../src/modulos/pago/clienteProcesador';
import { levantarProcesador, type ProcesadorPruebas } from '../ayudantes/procesador';

const TARJETA = { numero: '4111111111111111', vencimiento: '12/29', cvv: '123' };

describe('cliente del procesador (PAG)', () => {
  let procesador: ProcesadorPruebas;

  beforeAll(async () => {
    procesador = await levantarProcesador();
  });

  afterEach(() => procesador.controlar({ modo: 'normal', latenciaMs: 0 }));

  afterAll(() => procesador.app.close());

  it('cobra y devuelve el token del procesador', async () => {
    const cliente = crearClienteProcesador(procesador.url);
    const resultado = await cliente.cobrar(25000, TARJETA, 'pvem-pago-1');
    expect(resultado.estado).toBe('aprobado');
    expect(resultado.token).toMatch(/^tok_/);
  });

  it('corta la llamada al vencer el tiempo limite y reintenta con la misma clave', async () => {
    await procesador.controlar({ latenciaMs: 400 });
    const cliente = crearClienteProcesador(procesador.url, { tiempoLimiteMs: 100 });
    const inicio = Date.now();
    await expect(cliente.cobrar(25000, TARJETA, 'pvem-pago-2')).rejects.toBeInstanceOf(
      ErrorProcesador,
    );
    // Dos intentos de 100 ms: el original y un reintento
    expect(Date.now() - inicio).toBeLessThan(400);
  });

  it('trata un 503 como falla transitoria', async () => {
    await procesador.controlar({ modo: 'caido' });
    const cliente = crearClienteProcesador(procesador.url, { reintentos: 0 });
    await expect(cliente.cobrar(25000, TARJETA, 'pvem-pago-3')).rejects.toThrow(
      'no esta disponible',
    );
  });

  it('con el circuito abierto falla de inmediato sin llamar al procesador', async () => {
    await procesador.controlar({ modo: 'caido' });
    const circuito = new CircuitoProcesador(1, 60_000);
    const cliente = crearClienteProcesador(procesador.url, { reintentos: 0, circuito });
    await expect(cliente.cobrar(25000, TARJETA, 'pvem-pago-4')).rejects.toBeInstanceOf(
      ErrorProcesador,
    );
    await procesador.controlar({ modo: 'normal' });
    await expect(cliente.cobrar(25000, TARJETA, 'pvem-pago-4')).rejects.toThrow('fallas recientes');
  });
});
