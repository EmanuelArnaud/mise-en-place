import { describe, expect, it } from 'vitest';
import { carregarDados, ErroDeDados, type Buscador } from '../src/dados/carregar';
import { buscadorLocal } from './ajudas';

describe('carregarDados', () => {
  it('carrega e valida os dados reais', async () => {
    const dados = await carregarDados('/', buscadorLocal);
    expect(dados.temas).toHaveLength(5);
    expect(dados.menus).toHaveLength(15);
    expect(dados.categorias).toHaveLength(12);
  });

  it('monta as URLs a partir da base, com ou sem barra final', async () => {
    const urls: string[] = [];
    const registrador: Buscador = (url) => {
      urls.push(url);
      return buscadorLocal(url);
    };
    await carregarDados('/jogo', registrador);
    expect(urls).toContain('/jogo/dados/temas.json');
    expect(urls.every((u) => u.startsWith('/jogo/dados/'))).toBe(true);
  });

  it('falha com o nome do arquivo e o status quando o arquivo não existe', async () => {
    const semMenus: Buscador = (url) =>
      url.endsWith('menus.json') ? Promise.resolve({ ok: false, status: 404, json: async () => ({}) }) : buscadorLocal(url);
    await expect(carregarDados('/', semMenus)).rejects.toThrow(ErroDeDados);
    await expect(carregarDados('/', semMenus)).rejects.toThrow('menus.json: não foi possível carregar (HTTP 404)');
  });

  it('junta os problemas de esquema de todos os arquivos', async () => {
    const quebrado: Buscador = async (url) => {
      if (url.endsWith('menus.json')) return { ok: true, status: 200, json: async () => [{ id: 'x' }] };
      if (url.endsWith('temas.json')) return { ok: true, status: 200, json: async () => [{ id: 'Ruim Id', nome: 'A' }] };
      return buscadorLocal(url);
    };
    try {
      await carregarDados('/', quebrado);
      throw new Error('deveria ter falhado');
    } catch (erro) {
      expect(erro).toBeInstanceOf(ErroDeDados);
      const texto = (erro as ErroDeDados).problemas.join('\n');
      expect(texto).toContain('menus.json');
      expect(texto).toContain('temas.json');
    }
  });

  it('falha quando um arquivo não é JSON válido', async () => {
    const naoJson: Buscador = async (url) =>
      url.endsWith('itens.json')
        ? { ok: true, status: 200, json: async () => JSON.parse('{ não é json') as unknown }
        : buscadorLocal(url);
    await expect(carregarDados('/', naoJson)).rejects.toThrow('itens.json');
  });

  it('falha quando uma referência entre arquivos está quebrada', async () => {
    const menuOrfao: Buscador = async (url) =>
      url.endsWith('menus.json')
        ? {
            ok: true,
            status: 200,
            json: async () => [{ id: 'x-1', temaId: 'x', entrada: 'a', pratoPrincipal: 'b', sobremesa: 'c', preco: 60, custoPorcao: 24 }],
          }
        : buscadorLocal(url);
    await expect(carregarDados('/', menuOrfao)).rejects.toThrow('tema inexistente "x"');
  });
});
