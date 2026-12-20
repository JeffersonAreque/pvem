import { construirProcesador, cumpleLuhn, decidirCobro } from '../../src/procesador/app';

const TARJETA = { numero: '4111111111111111', vencimiento: '12/29', cvv: '123' };

describe('procesador de pagos simulado', () => {
  it('valida el digito de control de Luhn', () => {
    expect(cumpleLuhn('4111111111111111')).toBe(true);
    expect(cumpleLuhn('4111111111111112')).toBe(false);
  });

  it('aprueba una tarjeta valida y entrega un token sin el numero', () => {
    const resultado = decidirCobro(TARJETA);
    expect(resultado.estado).toBe('aprobado');
    expect(resultado.token).toMatch(/^tok_[0-9a-f]{24}$/);
    expect(resultado.ultimosDigitos).toBe('1111');
    expect(JSON.stringify(resultado)).not.toContain(TARJETA.numero);
  });

  it('rechaza tarjetas invalidas o sin fondos', () => {
    expect(decidirCobro({ ...TARJETA, numero: '4111111111111112' }).motivo).toBe(
      'Tarjeta no valida',
    );
    const sinFondos = decidirCobro({ ...TARJETA, numero: '4000000000000002' });
    expect(sinFondos).toMatchObject({ estado: 'rechazado', motivo: 'Fondos insuficientes' });
  });

  describe('API', () => {
    const app = construirProcesador({ latenciaMs: 0, modo: 'normal' });
    const cobrar = (clave: string) =>
      app.inject({
        method: 'POST',
        url: '/v1/cobros',
        headers: { 'idempotency-key': clave },
        payload: { montoCentimos: 25000, tarjeta: TARJETA },
      });

    afterAll(() => app.close());

    it('responde su estado de salud', async () => {
      expect((await app.inject({ method: 'GET', url: '/v1/salud' })).json()).toEqual({
        estado: 'ok',
        modo: 'normal',
      });
    });

    it('devuelve el mismo cobro para la misma clave de idempotencia', async () => {
      const primero = (await cobrar('clave-0001')).json();
      const segundo = (await cobrar('clave-0001')).json();
      expect(segundo).toEqual(primero);
      expect((await cobrar('clave-0002')).json().cobroId).not.toBe(primero.cobroId);
    });

    it('exige la clave de idempotencia', async () => {
      const respuesta = await app.inject({
        method: 'POST',
        url: '/v1/cobros',
        payload: { montoCentimos: 25000, tarjeta: TARJETA },
      });
      expect(respuesta.statusCode).toBe(400);
    });

    it('responde 503 en modo caido y vuelve a cobrar al restablecerse', async () => {
      await app.inject({ method: 'PUT', url: '/v1/control', payload: { modo: 'caido' } });
      expect((await cobrar('clave-0003')).statusCode).toBe(503);
      await app.inject({ method: 'PUT', url: '/v1/control', payload: { modo: 'normal' } });
      expect((await cobrar('clave-0003')).statusCode).toBe(200);
    });
  });
});
