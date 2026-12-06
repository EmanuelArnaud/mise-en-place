import { existsSync, readFileSync } from 'node:fs';
import { basename } from 'node:path';
import type { Buscador } from '../src/dados/carregar';
import type { DefinicaoItem } from '../src/jogo/sala';
import { CONJUNTOS, NOMES_CONJUNTOS, type DadosJogo } from '../src/dados/esquemas';

const PASTA_DADOS = new URL('../public/dados/', import.meta.url);

export function lerJson(arquivo: string): unknown {
  return JSON.parse(readFileSync(new URL(arquivo, PASTA_DADOS), 'utf8'));
}

/** Lê os dados reais de public/dados/ sem validar. */
export function lerDadosReais(): DadosJogo {
  return Object.fromEntries(NOMES_CONJUNTOS.map((nome) => [nome, lerJson(CONJUNTOS[nome].arquivo)])) as DadosJogo;
}

/** Buscador que serve os arquivos de public/dados/ direto do disco. */
export const buscadorLocal: Buscador = async (url) => {
  const caminho = new URL(basename(url), PASTA_DADOS);
  if (!existsSync(caminho)) return { ok: false, status: 404, json: async () => ({}) };
  return { ok: true, status: 200, json: async () => JSON.parse(readFileSync(caminho, 'utf8')) as unknown };
};

/** Dados mínimos e válidos para testar as regras de referência. */
export function dadosMinimos(): DadosJogo {
  return {
    temas: [{ id: 'arabe', nome: 'Árabe' }],
    menus: [{ id: 'arabe-1', temaId: 'arabe', entrada: 'Falafel', pratoPrincipal: 'Kafta Grelhada', sobremesa: 'Baklava' }],
    categorias: [{ id: 'mesas', nome: 'Mesas' }],
    atributos: [{ id: 'confortavel', nome: 'Confortável', tipo: 'fisico' }],
    subcategorias: [{ id: 'mesa-redonda', categoriaId: 'mesas', nome: 'Mesa redonda', atributos: ['confortavel'] }],
    itens: [{ id: 'mesa-madeira', nome: 'Mesa de madeira', categoriaId: 'mesas', subcategoriaId: 'mesa-redonda', gratuito: true, sprite: 'table', colunas: 2, linhas: 1, custo: 120 }],
  };
}

/** Catálogo mínimo para testar sala e partida: uma mesa 2×1 e uma cadeira 1×1. */
export function definicoesDeTeste(): Map<string, DefinicaoItem> {
  return new Map<string, DefinicaoItem>([
    ['mesa', { id: 'mesa', nome: 'Mesa', categoriaId: 'mesas', sprite: 'table', colunas: 2, linhas: 1, custo: 100 }],
    ['cadeira', { id: 'cadeira', nome: 'Cadeira', categoriaId: 'cadeiras', sprite: 'chair', colunas: 1, linhas: 1, custo: 40 }],
  ]);
}
