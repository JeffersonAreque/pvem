import { CircuitoProcesador } from '../../src/modulos/pago/circuito';

describe('circuit breaker del procesador (PAG, RNF-07)', () => {
  let ahora: number;
  const reloj = () => ahora;

  beforeEach(() => {
    ahora = 0;
  });

  it('se abre tras el umbral de fallos seguidos y deja de llamar', () => {
    const circuito = new CircuitoProcesador(3, 1000, reloj);
    circuito.registrarFallo();
    circuito.registrarFallo();
    expect(circuito.estado).toBe('cerrado');
    circuito.registrarFallo();
    expect(circuito.estado).toBe('abierto');
    expect(circuito.permiteLlamar()).toBe(false);
  });

  it('pasa a semiabierto al terminar la espera y se cierra con un exito', () => {
    const circuito = new CircuitoProcesador(1, 1000, reloj);
    circuito.registrarFallo();
    ahora = 1000;
    expect(circuito.estado).toBe('semiabierto');
    expect(circuito.permiteLlamar()).toBe(true);
    circuito.registrarExito();
    expect(circuito.estado).toBe('cerrado');
  });

  it('vuelve a abrirse si falla la llamada de prueba en semiabierto', () => {
    const circuito = new CircuitoProcesador(5, 1000, reloj);
    for (let i = 0; i < 5; i += 1) circuito.registrarFallo();
    ahora = 1500;
    circuito.registrarFallo();
    expect(circuito.estado).toBe('abierto');
  });

  it('un exito reinicia la cuenta de fallos', () => {
    const circuito = new CircuitoProcesador(2, 1000, reloj);
    circuito.registrarFallo();
    circuito.registrarExito();
    circuito.registrarFallo();
    expect(circuito.estado).toBe('cerrado');
  });

  it('usa el reloj del sistema por defecto', () => {
    expect(new CircuitoProcesador().estado).toBe('cerrado');
  });
});
