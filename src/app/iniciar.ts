import { NOME_BANCO, SALA } from '../config/jogo';
import { carregarDados } from '../dados/carregar';
import type { DadosJogo } from '../dados/esquemas';
import { Partida } from '../jogo/partida';
import type { DefinicaoItem } from '../jogo/sala';
import { criarArmazenamento, type Armazenamento } from '../save/armazenamento';
import type { Save } from '../save/esquema';
import { GerenciadorSave, type OrigemSave } from '../save/gerenciador';

export interface Contexto {
  dados: DadosJogo;
  save: Save;
  origemSave: OrigemSave;
  /** false quando o save só existe em memória. */
  persistente: boolean;
  /** Base dos arquivos estáticos (dados e imagens). */
  baseUrl: string;
  partida: Partida;
  /** Grava dinheiro e sala no save. */
  salvarPartida(): Promise<void>;
}

export interface OpcoesIniciar {
  /** Base dos arquivos estáticos (import.meta.env.BASE_URL no Vite). */
  baseUrl: string;
  armazenamento?: Armazenamento;
}

/** Tudo que o jogo precisa antes de abrir: dados validados, save carregado e partida montada. */
export async function iniciar(opcoes: OpcoesIniciar): Promise<Contexto> {
  const dados = await carregarDados(opcoes.baseUrl);
  const armazenamento = opcoes.armazenamento ?? (await criarArmazenamento(NOME_BANCO));
  const gerenciador = new GerenciadorSave(armazenamento);
  const { save, origem } = await gerenciador.registrarSessao();

  const definicoes = new Map<string, DefinicaoItem>(
    dados.itens.map((i) => [
      i.id,
      { id: i.id, nome: i.nome, categoriaId: i.categoriaId, sprite: i.sprite, colunas: i.colunas, linhas: i.linhas, custo: i.custo },
    ]),
  );
  const partida = new Partida(definicoes, { dinheiro: save.dinheiro, sala: save.sala }, SALA.colunas, SALA.linhas);
  if (partida.descartados.length > 0) {
    console.warn(`${partida.descartados.length} item(ns) do save não puderam ser restaurados`, partida.descartados);
  }

  let atual = save;
  const salvarPartida = async (): Promise<void> => {
    atual = { ...atual, ...partida.paraEstado(), atualizadoEm: new Date().toISOString() };
    await gerenciador.salvar(atual);
  };

  return { dados, save, origemSave: origem, persistente: gerenciador.persistente, baseUrl: opcoes.baseUrl, partida, salvarPartida };
}
