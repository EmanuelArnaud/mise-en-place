import { ENTRADA, NOME_BANCO, SALA } from '../config/jogo';
import { carregarDados } from '../dados/carregar';
import type { DadosJogo } from '../dados/esquemas';
import { montarDefinicoesItens, montarDefinicoesMenus } from '../jogo/catalogo';
import { Partida } from '../jogo/partida';
import type { DefinicaoItem } from '../jogo/sala';
import type { DefinicaoMenu } from '../jogo/tipos';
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
  definicoesItens: ReadonlyMap<string, DefinicaoItem>;
  definicoesMenus: ReadonlyMap<string, DefinicaoMenu>;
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

  const definicoesItens = montarDefinicoesItens(dados);
  const definicoesMenus = montarDefinicoesMenus(dados);
  const partida = new Partida(
    definicoesItens,
    definicoesMenus,
    { dinheiro: save.dinheiro, sala: save.sala, dia: save.dia },
    SALA.colunas,
    SALA.linhas,
    ENTRADA.celulas,
  );
  if (partida.descartados.length > 0) {
    console.warn(`${partida.descartados.length} item(ns) do save não puderam ser restaurados`, partida.descartados);
  }

  let atual = save;
  const salvarPartida = async (): Promise<void> => {
    atual = { ...atual, ...partida.paraEstado(), atualizadoEm: new Date().toISOString() };
    await gerenciador.salvar(atual);
  };

  return { dados, save, origemSave: origem, persistente: gerenciador.persistente, baseUrl: opcoes.baseUrl, partida, definicoesItens, definicoesMenus, salvarPartida };
}
