import { generarHashClave, verificarClave } from '../../src/compartido/contrasena';

describe('contrasena', () => {
  it('genera un hash que no contiene la clave y se verifica', async () => {
    const hash = await generarHashClave('clave-segura-1');
    expect(hash).not.toContain('clave-segura-1');
    expect(hash.startsWith('scrypt$')).toBe(true);
    await expect(verificarClave('clave-segura-1', hash)).resolves.toBe(true);
  });

  it('rechaza una clave incorrecta', async () => {
    const hash = await generarHashClave('clave-segura-1');
    await expect(verificarClave('otra-clave', hash)).resolves.toBe(false);
  });

  it('usa una sal distinta en cada hash', async () => {
    const [primero, segundo] = await Promise.all([
      generarHashClave('misma-clave'),
      generarHashClave('misma-clave'),
    ]);
    expect(primero).not.toBe(segundo);
  });

  it('rechaza un hash con formato desconocido', async () => {
    await expect(verificarClave('x', 'md5$abc$def')).resolves.toBe(false);
    await expect(verificarClave('x', 'texto-plano')).resolves.toBe(false);
  });
});
