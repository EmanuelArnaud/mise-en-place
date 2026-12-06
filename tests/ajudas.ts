import { existsSync, readFileSync } from 'node:fs';
import { basename } from 'node:path';
import type { Buscador } from '../src/dados/carregar';
import { Sala, type DefinicaoItem } from '../src/jogo/sala';
import { criarAleatorio } from '../src/jogo/aleatorio';
import { Servico } from '../src/jogo/servico';
import type { Papel } from '../src/jogo/tipos';
import type { EstadoPartida } from '../src/jogo/partida';
import type { DefinicaoMenu } from '../src/jogo/tipos';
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
    menus: [{ id: 'arabe-1', temaId: 'arabe', entrada: 'Falafel', pratoPrincipal: 'Kafta Grelhada', sobremesa: 'Baklava', preco: 60, custoPorcao: 24 }],
    categorias: [{ id: 'mesas', nome: 'Mesas' }],
    atributos: [{ id: 'confortavel', nome: 'Confortável', tipo: 'fisico' }],
    subcategorias: [{ id: 'mesa-redonda', categoriaId: 'mesas', nome: 'Mesa redonda', atributos: ['confortavel'] }],
    itens: [{ id: 'mesa-madeira', nome: 'Mesa de madeira', categoriaId: 'mesas', subcategoriaId: 'mesa-redonda', gratuito: true, sprite: 'table', colunas: 2, linhas: 1, custo: 120 }],
  };
}

/** Catálogo mínimo para testar sala e partida: uma mesa 2×1 e uma cadeira 1×1. */
export function definicoesDeTeste(): Map<string, DefinicaoItem> {
  return new Map<string, DefinicaoItem>([
    ['mesa', { id: 'mesa', nome: 'Mesa', categoriaId: 'mesas', sprite: 'table', colunas: 2, linhas: 1, custo: 100, funcao: 'mesa' }],
    ['bancada', { id: 'bancada', nome: 'Bancada', categoriaId: 'bancadas', sprite: 'kitchenCabinet', colunas: 1, linhas: 1, custo: 80, funcao: 'preparo' }],
    ['fogao', { id: 'fogao', nome: 'Fogão', categoriaId: 'fogoes', sprite: 'kitchenStove', colunas: 1, linhas: 1, custo: 220, funcao: 'fogao' }],
    ['cadeira', { id: 'cadeira', nome: 'Cadeira', categoriaId: 'cadeiras', sprite: 'chair', colunas: 1, linhas: 1, custo: 40, funcao: 'assento' }],
  ]);
}

/** Dois menus de teste: um de R$ 60 (porção a 24) e um de R$ 80 (porção a 30). */
export function menusDeTeste(): Map<string, DefinicaoMenu> {
  return new Map<string, DefinicaoMenu>([
    ['m1', { id: 'm1', temaId: 't', nome: 'Tema 1', entrada: 'E1', pratoPrincipal: 'P1', sobremesa: 'S1', preco: 60, custoPorcao: 24 }],
    ['m2', { id: 'm2', temaId: 't', nome: 'Tema 2', entrada: 'E2', pratoPrincipal: 'P2', sobremesa: 'S2', preco: 80, custoPorcao: 30 }],
    ['m3', { id: 'm3', temaId: 't', nome: 'Tema 3', entrada: 'E3', pratoPrincipal: 'P3', sobremesa: 'S3', preco: 70, custoPorcao: 27 }],
    ['m4', { id: 'm4', temaId: 't', nome: 'Tema 4', entrada: 'E4', pratoPrincipal: 'P4', sobremesa: 'S4', preco: 90, custoPorcao: 33 }],
  ]);
}

export function estadoDeTeste(dinheiro = 500): EstadoPartida {
  return { dinheiro, sala: { itens: [], proximoId: 1 }, dia: { numero: 1, papel: 'salao', menusEscolhidos: [], estoque: {} } };
}

export const ENTRADA_TESTE = [
  { coluna: 0, linha: 4 },
  { coluna: 0, linha: 5 },
];

/** Sala 10×8 com bancada e fogão no alto, uma mesa 2×1 com quatro cadeiras e a entrada na lateral. */
export function salaDeServico(opcoes: { semCadeiras?: boolean; semFogao?: boolean } = {}): Sala {
  const sala = new Sala(10, 8, definicoesDeTeste(), ENTRADA_TESTE);
  let id = 1;
  const por = (itemId: string, coluna: number, linha: number) => sala.adicionar({ id: id++, itemId, coluna, linha, rotacao: 0 });
  por('bancada', 2, 0);
  if (!opcoes.semFogao) por('fogao', 3, 0);
  por('mesa', 5, 4);
  if (!opcoes.semCadeiras) for (const [c, l] of [[5, 3], [6, 3], [5, 5], [6, 5]] as const) por('cadeira', c, l);
  return sala;
}

export interface OpcoesDeTeste {
  papel: Papel;
  semente?: number;
  sala?: Sala;
  estoqueInicial?: number;
  jogadorAutomatico?: boolean;
}

/** Um serviço com três menus, estoque e caixa de teste. */
export function novoServico(opcoes: OpcoesDeTeste) {
  const menus = [...menusDeTeste().values()].slice(0, 3);
  const estoque: Record<string, number> = Object.fromEntries(menus.map((m) => [m.id, opcoes.estoqueInicial ?? 999]));
  const caixa = { valor: 0 };
  const servico = new Servico({
    sala: opcoes.sala ?? salaDeServico(),
    menus,
    papel: opcoes.papel,
    jogadorInicial: { coluna: 8, linha: 6 },
    aleatorio: criarAleatorio(opcoes.semente ?? 1),
    consumirPorcao: (id) => {
      if ((estoque[id] ?? 0) <= 0) return false;
      estoque[id] = (estoque[id] ?? 0) - 1;
      return true;
    },
    receber: (valor) => {
      caixa.valor += valor;
    },
    jogadorAutomatico: opcoes.jogadorAutomatico ?? false,
  });
  return { servico, estoque, caixa, menus };
}
