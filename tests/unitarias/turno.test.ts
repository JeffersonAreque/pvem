import { firmarTurno, verificarTurno } from '../../src/modulos/espera/turno';

const SECRETO = 'secreto-de-pruebas-con-al-menos-32-caracteres';
const DATOS = { eventoId: '7', compradorId: '15', expira: Date.now() + 60_000 };

describe('turno firmado de la sala de espera (ESP)', () => {
  it('acepta un turno vigente del mismo evento', () => {
    const turno = firmarTurno(SECRETO, DATOS);
    expect(verificarTurno(SECRETO, turno, '7')).toEqual(DATOS);
  });

  it('rechaza un turno de otro evento', () => {
    expect(verificarTurno(SECRETO, firmarTurno(SECRETO, DATOS), '8')).toBeNull();
  });

  it('rechaza un turno vencido', () => {
    const turno = firmarTurno(SECRETO, { ...DATOS, expira: Date.now() - 1 });
    expect(verificarTurno(SECRETO, turno, '7')).toBeNull();
  });

  it('rechaza un turno firmado con otro secreto', () => {
    const turno = firmarTurno('otro-secreto-de-al-menos-32-caracteres-x', DATOS);
    expect(verificarTurno(SECRETO, turno, '7')).toBeNull();
  });

  it('rechaza un turno con la carga alterada', () => {
    const [, firma] = firmarTurno(SECRETO, DATOS).split('.');
    const carga = Buffer.from(JSON.stringify({ ...DATOS, compradorId: '99' })).toString(
      'base64url',
    );
    expect(verificarTurno(SECRETO, `${carga}.${firma}`, '7')).toBeNull();
  });

  it('rechaza tokens mal formados', () => {
    expect(verificarTurno(SECRETO, 'sin-punto', '7')).toBeNull();
    expect(verificarTurno(SECRETO, 'abc.def', '7')).toBeNull();
  });

  it('rechaza una carga que no es JSON aunque la firma sea valida', () => {
    const { createHmac } = jest.requireActual<typeof import('node:crypto')>('node:crypto');
    const carga = Buffer.from('no es json').toString('base64url');
    const firma = createHmac('sha256', SECRETO).update(`turno.${carga}`).digest('base64url');
    expect(verificarTurno(SECRETO, `${carga}.${firma}`, '7')).toBeNull();
  });
});
