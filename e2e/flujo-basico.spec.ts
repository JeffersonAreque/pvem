import { expect, test } from '@playwright/test';

const CLAVE_ADMINISTRADOR =
  process.env.SEMILLA_CLAVE_ADMINISTRADOR ?? 'cambiar-clave-administrador';
const CLAVE_COMPRADOR = process.env.SEMILLA_CLAVE_COMPRADOR ?? 'cambiar-clave-comprador';

test('el comprador ve los eventos y las butacas de la zona Occidente', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Eventos a la venta' })).toBeVisible();
  const tarjeta = page.locator('article', { hasText: 'Festival Rock Andino 2027' });
  await tarjeta.getByRole('link', { name: 'Ver zonas y butacas' }).click();

  await expect(page.getByRole('heading', { name: 'Festival Rock Andino 2027' })).toBeVisible();
  const occidente = page.getByRole('row', { name: /Occidente/ });
  await expect(occidente).toContainText('S/ 250.00');
  await occidente.getByRole('button', { name: 'Ver butacas' }).click();
  await expect(page.locator('#mapa [title="Butaca B-12: disponible"]')).toBeVisible();
});

test('el administrador inicia sesion y ve el panel de eventos', async ({ page }) => {
  await page.goto('/ingresar.html');
  await page.getByLabel('Correo').fill('admin@pvem.pe');
  await page.getByLabel('Clave').fill(CLAVE_ADMINISTRADOR);
  await page.getByRole('button', { name: 'Ingresar' }).click();

  await expect(page).toHaveURL(/administracion\.html$/);
  await expect(page.getByRole('heading', { name: 'Administración' })).toBeVisible();
  await expect(page.getByRole('row', { name: /Clásico del Sur/ })).toBeVisible();
});

test('una clave incorrecta muestra un mensaje de error', async ({ page }) => {
  await page.goto('/ingresar.html');
  await page.getByLabel('Correo').fill('admin@pvem.pe');
  await page.getByLabel('Clave').fill('clave-incorrecta');
  await page.getByRole('button', { name: 'Ingresar' }).click();
  await expect(page.getByRole('status')).toHaveText('Correo o clave incorrectos');
});

test('el comprador compra una entrada desde la sala de espera hasta el codigo QR', async ({
  page,
}) => {
  await page.goto('/');
  const tarjeta = page.locator('article', { hasText: 'Final de la Liga Nacional de Voleibol' });
  await tarjeta.getByRole('link', { name: 'Ver zonas y butacas' }).click();

  // Sin sesion, la sala de espera pide ingresar y vuelve al evento
  await page.getByRole('button', { name: 'Entrar a la venta' }).click();
  await page.getByLabel('Correo').fill('comprador@pvem.pe');
  await page.getByLabel('Clave').fill(CLAVE_COMPRADOR);
  await page.getByRole('button', { name: 'Ingresar' }).click();
  await expect(page).toHaveURL(/evento\.html\?id=/);
  await page.getByRole('button', { name: 'Entrar a la venta' }).click();
  await expect(page.locator('#estado-cola')).toContainText('Es tu turno');

  await page.getByRole('row', { name: /Sur/ }).getByRole('button', { name: 'Ver butacas' }).click();
  await page.locator('#mapa button.butaca:not([disabled])').first().click();
  await expect(page.locator('#mis-reservas')).toBeVisible();
  await page.getByRole('link', { name: 'Ir a pagar' }).click();

  await expect(page.locator('#total')).toContainText('S/ 45.00');
  await page.getByLabel('Número de tarjeta').fill('4111 1111 1111 1111');
  await page.getByLabel('Vencimiento (MM/AA)').fill('12/29');
  await page.getByLabel('CVV').fill('123');
  await page.getByRole('button', { name: 'Pagar' }).click();

  await expect(page).toHaveURL(/entradas\.html$/, { timeout: 30000 });
  await expect(
    page.getByRole('img', { name: /Código QR de la entrada Sur/ }).first(),
  ).toBeVisible();
});

// DEF-2026-0008: el navegador convierte "/\" en "//", asi que la ruta parece local y no lo es
for (const volver of [
  '/\\ejemplo.org/',
  '//ejemplo.org/',
  '/.//ejemplo.org/',
  '/./\\ejemplo.org/',
  'https://ejemplo.org/',
]) {
  test(`el inicio de sesion no redirige fuera del sitio con volver=${volver}`, async ({
    page,
    baseURL,
  }) => {
    await page.goto(`/ingresar.html?volver=${encodeURIComponent(volver)}`);
    await page.getByLabel('Correo').fill('comprador@pvem.pe');
    await page.getByLabel('Clave').fill(CLAVE_COMPRADOR);
    await page.getByRole('button', { name: 'Ingresar' }).click();
    await page.waitForURL((url) => !url.pathname.endsWith('/ingresar.html'));
    // Puede terminar en una ruta inexistente del sitio, pero nunca en otro origen
    expect(new URL(page.url()).origin).toBe(new URL(baseURL ?? '').origin);
  });
}

test('el inicio de sesion vuelve a la pagina del sitio desde la que se llego', async ({ page }) => {
  await page.goto(`/ingresar.html?volver=${encodeURIComponent('/entradas.html')}`);
  await page.getByLabel('Correo').fill('comprador@pvem.pe');
  await page.getByLabel('Clave').fill(CLAVE_COMPRADOR);
  await page.getByRole('button', { name: 'Ingresar' }).click();
  await expect(page).toHaveURL(/\/entradas\.html$/);
});

test('DEF-2026-0002: el panel de administracion avisa si no puede cargar los eventos', async ({
  page,
}) => {
  await page.route('**/api/v1/administracion/eventos', (ruta) =>
    ruta.fulfill({
      status: 503,
      contentType: 'application/json',
      body: JSON.stringify({ error: 'Servicio no disponible' }),
    }),
  );
  await page.goto('/ingresar.html');
  await page.getByLabel('Correo').fill('admin@pvem.pe');
  await page.getByLabel('Clave').fill(CLAVE_ADMINISTRADOR);
  await page.getByRole('button', { name: 'Ingresar' }).click();
  await expect(page).toHaveURL(/administracion\.html$/);
  await expect(page.locator('#mensaje')).toHaveText('Servicio no disponible');
});
