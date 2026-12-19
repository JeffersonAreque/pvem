import { expect, test } from '@playwright/test';

const CLAVE_ADMINISTRADOR =
  process.env.SEMILLA_CLAVE_ADMINISTRADOR ?? 'cambiar-clave-administrador';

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
