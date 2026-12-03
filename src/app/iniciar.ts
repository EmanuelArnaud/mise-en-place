import { NOME_BANCO } from '../config/jogo';
import { carregarDados } from '../dados/carregar';
import type { DadosJogo } from '../dados/esquemas';
import { criarArmazenamento, type Armazenamento } from '../save/armazenamento';
import type { Save } from '../save/esquema';
import { GerenciadorSave, type OrigemSave } from '../save/gerenciador';

export interface Contexto {
  dados: DadosJogo;
  save: Save;
  origemSave: OrigemSave;
  /** false quando o save só existe em memória. */
  persistente: boolean;
}

export interface OpcoesIniciar {
  /** Base dos arquivos estáticos (import.meta.env.BASE_URL no Vite). */
  baseUrl: string;
  armazenamento?: Armazenamento;
}

/** Tudo que o jogo precisa antes de abrir: dados validados e save carregado. */
export async function iniciar(opcoes: OpcoesIniciar): Promise<Contexto> {
  const dados = await carregarDados(opcoes.baseUrl);
  const armazenamento = opcoes.armazenamento ?? (await criarArmazenamento(NOME_BANCO));
  const gerenciador = new GerenciadorSave(armazenamento);
  const { save, origem } = await gerenciador.registrarSessao();
  return { dados, save, origemSave: origem, persistente: gerenciador.persistente };
}
