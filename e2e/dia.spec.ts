import { expect, test, type Page } from '@playwright/test';
import { gradeParaMundo } from '../src/core/isometrica';

type Papel = 'cozinha' | 'salao';

/** Sala pronta para servir: bancada e fogão no alto, uma mesa com quatro cadeiras. */
function saveMobiliado(papel: Papel, opcoes: { menus?: boolean; semFogao?: boolean } = {}) {
  const itens = [
    { id: 1, itemId: 'bancada', coluna: 2, linha: 0, rotacao: 0 },
    ...(opcoes.semFogao ? [] : [{ id: 2, itemId: 'fogao', coluna: 3, linha: 0, rotacao: 0 }]),
    { id: 3, itemId: 'mesa-toalha', coluna: 5, linha: 4, rotacao: 0 },
    { id: 4, itemId: 'cadeira-madeira', coluna: 5, linha: 3, rotacao: 0 },
    { id: 5, itemId: 'cadeira-madeira', coluna: 6, linha: 3, rotacao: 0 },
    { id: 6, itemId: 'cadeira-estofada', coluna: 5, linha: 5, rotacao: 0 },
    { id: 7, itemId: 'cadeira-estofada', coluna: 6, linha: 5, rotacao: 0 },
  ];
  const menus = opcoes.menus === false ? [] : ['oriental-1', 'oriental-2', 'oriental-3'];
  return {
    versao: 3,
    criadoEm: '2026-12-05T10:00:00.000Z',
    atualizadoEm: '2026-12-05T10:00:00.000Z',
    sessoes: 1,
    dinheiro: 2000,
    sala: { itens, proximoId: 8 },
    dia: { numero: 1, papel, menusEscolhidos: menus, estoque: Object.fromEntries(menus.map((m) => [m, 20])) },
  };
}

/** Abre o jogo, grava um save de teste no IndexedDB e recarrega para ele valer. */
async function abrirCom(page: Page, save: unknown, velocidade = 1): Promise<void> {
  await page.goto('/');
  await expect(page.locator('#estado')).toHaveAttribute('data-modo', 'jogar', { timeout: 15_000 });
  await page.evaluate(
    (s) =>
      new Promise<void>((resolve, reject) => {
        const pedido = indexedDB.open('titulo-do-jogo', 1);
        pedido.onsuccess = () => {
          const tx = pedido.result.transaction('chave-valor', 'readwrite');
          tx.objectStore('chave-valor').put(JSON.stringify(s), 'save');
          tx.oncomplete = () => resolve();
          tx.onerror = () => reject(tx.error);
        };
        pedido.onerror = () => reject(pedido.error);
      }),
    save,
  );
  await page.goto(`/?velocidade=${velocidade}`);
  await expect(page.locator('#estado')).toHaveAttribute('data-modo', 'jogar', { timeout: 15_000 });
}

async function estado(page: Page): Promise<Record<string, string | undefined>> {
  return page.locator('#estado').evaluate((el) => ({ ...(el as HTMLElement).dataset }));
}

/** Joga o dia como uma pessoa: quando o personagem está parado, clica na primeira célula destacada. */
async function jogarODia(page: Page, limiteMs = 150_000): Promise<void> {
  const fim = Date.now() + limiteMs;
  let cliques = 0;
  while (Date.now() < fim) {
    const e = await estado(page);
    if (e['fase'] === 'encerrado') return;
    if (e['fase'] === 'preparo' && e['papel'] === 'salao') {
      await page.locator('#btn-abrir').click(); // o ajudante prepara a cozinha; o salão não precisa esperar
    } else if (e['movendo'] === 'false') {
      const acoes = JSON.parse(e['acoes'] ?? '[]') as Array<[number, number, string]>;
      const primeira = acoes[0];
      if (primeira) {
        const { x, y } = gradeParaMundo(primeira[0], primeira[1]);
        await page.mouse.click(x, y);
        cliques++;
      }
    }
    await page.waitForTimeout(120);
  }
  throw new Error(`O dia não terminou em ${limiteMs / 1000} s (cliques: ${cliques}); estado: ${JSON.stringify(await estado(page))}`);
}

async function comecarODia(page: Page): Promise<void> {
  await page.locator('#btn-dia').click();
  await expect(page.locator('#planejamento')).toBeVisible();
  await expect(page.locator('#btn-comecar')).toBeEnabled();
  await page.locator('#btn-comecar').click();
  await expect(page.locator('#estado')).toHaveAttribute('data-fase', 'preparo');
}

test('planeja o dia pela interface: função, 3 menus, compras e requisitos', async ({ page }) => {
  await abrirCom(page, saveMobiliado('salao', { menus: false }));
  await page.locator('#btn-dia').click();
  await expect(page.locator('#dia-titulo')).toHaveText('Dia 1');
  await expect(page.locator('#req-fogao')).toHaveAttribute('data-ok', 'true');
  await expect(page.locator('#req-menus')).toHaveAttribute('data-ok', 'false');
  await expect(page.locator('#req-estoque')).toHaveAttribute('data-ok', 'false');
  await expect(page.locator('#btn-comecar')).toBeDisabled();

  await page.locator('#papel-cozinha').click();
  await expect(page.locator('#estado')).toHaveAttribute('data-papel', 'cozinha');

  for (const id of ['oriental-1', 'oriental-2', 'oriental-3']) await page.locator(`#menu-${id}`).click();
  await expect(page.locator('#estado')).toHaveAttribute('data-menus', '3');
  await page.locator('#menu-modernista-1').click(); // o quarto menu é recusado
  await expect(page.locator('#estado')).toHaveAttribute('data-menus', '3');
  await expect(page.locator('#mensagem-dia')).toContainText('Só dá para escolher 3 menus');

  await expect(page.locator('#btn-comecar')).toBeDisabled(); // ainda sem ingredientes
  await page.locator('#comprar-oriental-1-5').click();
  await expect(page.locator('#estado')).toHaveAttribute('data-porcoes', '5');
  await expect(page.locator('#estado')).toHaveAttribute('data-dinheiro', String(2000 - 5 * 24));
  await expect(page.locator('#btn-comecar')).toBeEnabled();

  await page.locator('#btn-comecar').click();
  await expect(page.locator('#estado')).toHaveAttribute('data-fase', 'preparo');
  await expect(page.locator('#btn-jogar')).toBeDisabled(); // sem trocar de modo no meio do dia
  await expect(page.locator('#btn-construir')).toBeDisabled();
  await page.locator('#btn-abrir').click();
  await expect(page.locator('#estado')).toHaveAttribute('data-fase', 'servico');
});

test('sem fogão a sala não abre', async ({ page }) => {
  await abrirCom(page, saveMobiliado('salao', { semFogao: true }));
  await page.locator('#btn-dia').click();
  await expect(page.locator('#req-fogao')).toHaveAttribute('data-ok', 'false');
  await expect(page.locator('#btn-comecar')).toBeDisabled();
});

for (const papel of ['salao', 'cozinha'] as const) {
  test(`um dia completo na função ${papel}, só com cliques, e o fechamento`, async ({ page }) => {
    test.setTimeout(240_000);
    await abrirCom(page, saveMobiliado(papel), 10);
    await comecarODia(page);
    await jogarODia(page);

    const fim = await estado(page);
    const atendidos = Number(fim['atendidos']);
    expect(atendidos).toBeGreaterThan(5);
    expect(Number(fim['receita'])).toBe(atendidos * 60);
    expect(Number(fim['dinheiro'])).toBe(2000 + Number(fim['receita'])); // o caixa recebeu a receita
    await expect(page.locator('#resumo-caixa h2')).toHaveText('Fim do dia 1');
    await expect(page.locator('#resumo-caixa')).toContainText('Receita do dia');

    await page.locator('#btn-fechar-dia').click();
    await expect(page.locator('#estado')).toHaveAttribute('data-fase', '');
    await expect(page.locator('#estado')).toHaveAttribute('data-dia', '2');
    await expect(page.locator('#dia-titulo')).toHaveText('Dia 2');
    await expect(page.locator('#btn-jogar')).toBeEnabled();
    const aposFechar = await estado(page);
    expect(Number(aposFechar['porcoes'])).toBeLessThan(60); // o dia gastou ingredientes

    // dia, dinheiro e estoque ficam salvos
    await page.goto('/');
    await expect(page.locator('#estado')).toHaveAttribute('data-modo', 'jogar', { timeout: 15_000 });
    const recarregado = await estado(page);
    expect(recarregado['dia']).toBe('2');
    expect(recarregado['dinheiro']).toBe(aposFechar['dinheiro']);
    expect(recarregado['porcoes']).toBe(aposFechar['porcoes']);
  });
}
