import { expect, test } from '@playwright/test';

test('a página carrega os dados e salva localmente', async ({ page }) => {
  await page.goto('/');

  const estado = page.locator('#estado');
  await expect(estado).toHaveAttribute('data-pronto', 'true');
  await expect(estado).toHaveAttribute('data-temas', '5');
  await expect(estado).toHaveAttribute('data-menus', '15');
  await expect(estado).toHaveAttribute('data-sessoes', '1');
  await expect(estado).toHaveAttribute('data-persistente', 'true');
  await expect(page.locator('canvas')).toHaveCount(1);
  await expect(page.locator('#erro')).toBeHidden();

  // O save sobrevive ao recarregar: a segunda abertura conta a sessão 2.
  await page.reload();
  await expect(estado).toHaveAttribute('data-sessoes', '2');
});
