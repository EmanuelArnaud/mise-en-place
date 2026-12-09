import { expect, test, type Locator, type Page } from '@playwright/test';
import { gradeParaMundo } from '../src/core/isometrica';

/** Posição na tela (pixels CSS) de uma célula, para qualquer tamanho de janela: o mundo é enquadrado e centralizado. */
function celulaNaTela(coluna: number, linha: number, largura: number, altura: number): { x: number; y: number } {
  const mundo = gradeParaMundo(coluna, linha);
  const zoom = Math.min(largura / 1280, altura / 720);
  return { x: (mundo.x - 640) * zoom + largura / 2, y: (mundo.y - 360) * zoom + altura / 2 };
}

async function abrir(page: Page): Promise<Locator> {
  await page.goto('/');
  const estado = page.locator('#estado');
  await expect(estado).toHaveAttribute('data-modo', 'jogar', { timeout: 20_000 });
  return estado;
}

async function medirCanvas(page: Page) {
  return page.evaluate(() => {
    const c = document.querySelector('canvas');
    if (!c) throw new Error('sem canvas');
    return { pixels: [c.width, c.height], exibicao: [c.clientWidth, c.clientHeight] };
  });
}

test.describe('tela de alta densidade (2×)', () => {
  test.use({ viewport: { width: 1000, height: 600 }, deviceScaleFactor: 2 });

  test('o canvas tem pixels reais e o clique continua acertando a célula', async ({ page }) => {
    test.setTimeout(90_000);
    const estado = await abrir(page);
    expect(await medirCanvas(page)).toEqual({ pixels: [2000, 1200], exibicao: [1000, 600] });

    const destino = celulaNaTela(1, 1, 1000, 600);
    await page.mouse.click(destino.x, destino.y);
    await expect(estado).toHaveAttribute('data-personagem', '1,1', { timeout: 40_000 });

    // e em modo construir: coloca uma lixeira em (4,3) e o personagem para ao lado dela
    await page.locator('#btn-construir').click();
    await page.locator('#item-lixeira').click();
    const celula = celulaNaTela(4, 3, 1000, 600);
    await page.mouse.click(celula.x, celula.y);
    await expect(estado).toHaveAttribute('data-itens', '1');
  });
});

test.describe('redimensionar numa tela de densidade 2×', () => {
  test.use({ viewport: { width: 800, height: 500 }, deviceScaleFactor: 2 });

  test('o canvas acompanha a janela e mantém os pixels reais', async ({ page }) => {
    test.setTimeout(60_000);
    await abrir(page);
    for (const [largura, altura] of [[1000, 600], [700, 700], [1200, 400]] as const) {
      await page.setViewportSize({ width: largura, height: altura });
      await expect
        .poll(async () => JSON.stringify(await medirCanvas(page)))
        .toBe(JSON.stringify({ pixels: [largura * 2, altura * 2], exibicao: [largura, altura] }));
    }
  });
});

test.describe('densidade 3 usa no máximo 2×', () => {
  test.use({ viewport: { width: 600, height: 400 }, deviceScaleFactor: 3 });

  test('o canvas tem o dobro de pixels, não o triplo', async ({ page }) => {
    await abrir(page);
    expect(await medirCanvas(page)).toEqual({ pixels: [1200, 800], exibicao: [600, 400] });
  });
});

test.describe('janela estreita (celular em pé)', () => {
  test.use({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3 });

  test('o painel de itens não cobre os botões do HUD, e dá para voltar ao modo Jogar', async ({ page }) => {
    const estado = await abrir(page);
    await page.locator('#btn-construir').click();
    await expect(page.locator('#catalogo')).toBeVisible();
    const hud = await page.locator('#hud').boundingBox();
    const painel = await page.locator('#catalogo').boundingBox();
    expect(hud && painel && painel.y >= hud.y + hud.height).toBe(true); // o painel começa abaixo do HUD
    expect(painel!.x + painel!.width).toBeLessThanOrEqual(390);
    await page.locator('#btn-jogar').click();
    await expect(estado).toHaveAttribute('data-modo', 'jogar');
    await expect(page.locator('#catalogo')).toBeHidden();
  });
});

test('continua acertando a célula depois de redimensionar a janela', async ({ page }) => {
  test.setTimeout(120_000);
  const estado = await abrir(page);
  const percurso: Array<[number, number, number, number]> = [
    [1024, 768, 8, 1],
    [1600, 900, 1, 6],
    [1100, 500, 8, 6],
    [900, 900, 2, 3],
  ];
  for (const [largura, altura, coluna, linha] of percurso) {
    await page.setViewportSize({ width: largura, height: altura });
    await expect.poll(async () => (await medirCanvas(page)).exibicao.join('x')).toBe(`${largura}x${altura}`);
    const destino = celulaNaTela(coluna, linha, largura, altura);
    await page.mouse.click(destino.x, destino.y);
    await expect(estado).toHaveAttribute('data-personagem', `${coluna},${linha}`, { timeout: 40_000 });
  }
});
