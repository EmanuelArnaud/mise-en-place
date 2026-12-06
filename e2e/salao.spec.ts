import { expect, test, type Locator, type Page } from '@playwright/test';
import { gradeParaMundo } from '../src/core/isometrica';

// A janela do teste tem 1280×720, o mesmo tamanho da tela base: zoom 1, então mundo = tela.
async function abrir(page: Page): Promise<Locator> {
  await page.goto('/');
  const estado = page.locator('#estado');
  await expect(estado).toHaveAttribute('data-modo', 'jogar', { timeout: 15_000 });
  return estado;
}

async function clicarCelula(page: Page, coluna: number, linha: number): Promise<void> {
  const { x, y } = gradeParaMundo(coluna, linha);
  await page.mouse.click(x, y);
}

async function construir(page: Page): Promise<void> {
  await page.locator('#btn-construir').click();
  await expect(page.locator('#catalogo')).toBeVisible();
}

test('compra e coloca itens, e a sala e o dinheiro persistem ao recarregar', async ({ page }) => {
  const estado = await abrir(page);
  await expect(estado).toHaveAttribute('data-dinheiro', '1000');
  await expect(estado).toHaveAttribute('data-itens', '0');

  await construir(page);
  await page.locator('#item-mesa-madeira').click();
  await expect(estado).toHaveAttribute('data-mao', 'mesa-madeira');
  await clicarCelula(page, 3, 3);
  await expect(estado).toHaveAttribute('data-itens', '1');
  await expect(estado).toHaveAttribute('data-dinheiro', '880');

  // colocar de novo no mesmo lugar é recusado, sem gastar
  await clicarCelula(page, 3, 3);
  await expect(page.locator('#mensagem')).toHaveText('Esse espaço está ocupado.');
  await expect(estado).toHaveAttribute('data-itens', '1');
  await expect(estado).toHaveAttribute('data-dinheiro', '880');

  await page.locator('#item-cadeira-madeira').click();
  await clicarCelula(page, 2, 5);
  await expect(estado).toHaveAttribute('data-itens', '2');
  await expect(estado).toHaveAttribute('data-dinheiro', '840');

  await page.keyboard.press('Escape');
  await expect(estado).toHaveAttribute('data-mao', '');

  await page.reload();
  await expect(estado).toHaveAttribute('data-modo', 'jogar', { timeout: 15_000 });
  await expect(estado).toHaveAttribute('data-itens', '2');
  await expect(estado).toHaveAttribute('data-dinheiro', '840');
});

test('recusa a compra quando falta dinheiro', async ({ page }) => {
  const estado = await abrir(page);
  await construir(page);
  await page.locator('#item-geladeira').click();
  for (const [c, l] of [[1, 1], [3, 1], [5, 1]] as const) await clicarCelula(page, c, l);
  await expect(estado).toHaveAttribute('data-itens', '3');
  await expect(estado).toHaveAttribute('data-dinheiro', '220');
  await clicarCelula(page, 7, 1);
  await expect(page.locator('#mensagem')).toHaveText('Dinheiro insuficiente.');
  await expect(estado).toHaveAttribute('data-itens', '3');
});

test('seleciona, move e remove um item, devolvendo o dinheiro', async ({ page }) => {
  const estado = await abrir(page);
  await construir(page);
  await page.locator('#item-pia').click();
  await clicarCelula(page, 4, 4);
  await expect(estado).toHaveAttribute('data-dinheiro', '850');
  await page.keyboard.press('Escape');

  await clicarCelula(page, 4, 4);
  await expect(estado).toHaveAttribute('data-selecionado', '1');
  await page.locator('#btn-mover').click();
  await clicarCelula(page, 6, 2);
  await expect(estado).toHaveAttribute('data-dinheiro', '850'); // mover é de graça
  await expect(estado).toHaveAttribute('data-itens', '1');

  await clicarCelula(page, 6, 2);
  await expect(estado).toHaveAttribute('data-selecionado', '1');
  await page.locator('#btn-remover').click();
  await expect(estado).toHaveAttribute('data-itens', '0');
  await expect(estado).toHaveAttribute('data-dinheiro', '1000');
});

test('o personagem anda até a célula clicada, só com cliques', async ({ page }) => {
  const estado = await abrir(page);
  await expect(estado).toHaveAttribute('data-personagem', '8,6');
  await clicarCelula(page, 1, 1);
  await expect(estado).toHaveAttribute('data-movendo', 'true');
  await expect(estado).toHaveAttribute('data-personagem', '1,1', { timeout: 10_000 });
  await expect(estado).toHaveAttribute('data-movendo', 'false');
});

test('o personagem contorna os itens e chega perto do item clicado', async ({ page }) => {
  const estado = await abrir(page);
  await construir(page);
  await page.locator('#item-lixeira').click();
  // uma fileira de lixeiras na linha 3, com uma única passagem na coluna 9
  for (let c = 0; c < 9; c++) await clicarCelula(page, c, 3);
  await expect(estado).toHaveAttribute('data-itens', '9');
  await page.keyboard.press('Escape');
  await page.locator('#btn-jogar').click();

  await clicarCelula(page, 0, 0);
  await expect(estado).toHaveAttribute('data-personagem', '0,0', { timeout: 15_000 });

  // clicar numa lixeira leva o personagem até uma célula ao lado dela
  await clicarCelula(page, 4, 3);
  await expect.poll(async () => {
    const [c, l] = ((await estado.getAttribute('data-personagem')) ?? '').split(',').map(Number);
    return Math.abs(c! - 4) + Math.abs(l! - 3);
  }, { timeout: 15_000 }).toBe(1);
  await expect(estado).toHaveAttribute('data-movendo', 'false');
});

test('não deixa construir em cima do personagem', async ({ page }) => {
  const estado = await abrir(page);
  await construir(page);
  await page.locator('#item-lixeira').click();
  await clicarCelula(page, 8, 6); // célula inicial do personagem
  await expect(page.locator('#mensagem')).toHaveText('O personagem está nesse lugar.');
  await expect(estado).toHaveAttribute('data-itens', '0');
});
