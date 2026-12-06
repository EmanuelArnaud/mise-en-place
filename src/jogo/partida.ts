import { REEMBOLSO } from '../config/jogo';
import type { Celula } from '../core/isometrica';
import { proximaRotacao, Sala, type DefinicaoItem, type ItemColocado, type MotivoRecusa, type Rotacao } from './sala';

export interface EstadoPartida {
  dinheiro: number;
  sala: { itens: ItemColocado[]; proximoId: number };
}

export type Recusa = MotivoRecusa | 'sem-dinheiro' | 'proibido' | 'inexistente';
export type Resultado = { ok: true; item: ItemColocado } | { ok: false; motivo: Recusa };

/** Dinheiro e sala do jogador, com as regras de comprar, mover, girar e remover itens. */
export class Partida {
  readonly sala: Sala;
  /** Itens do save que não puderam ser restaurados (item removido dos dados, fora da sala ou sobreposto). */
  readonly descartados: ItemColocado[] = [];
  private caixa: number;
  private proximoId: number;
  private readonly ouvintes = new Set<() => void>();

  constructor(
    private readonly definicoes: ReadonlyMap<string, DefinicaoItem>,
    estado: EstadoPartida,
    colunas: number,
    linhas: number,
  ) {
    this.sala = new Sala(colunas, linhas, definicoes);
    this.caixa = estado.dinheiro;
    this.proximoId = estado.sala.proximoId;
    for (const item of estado.sala.itens) {
      try {
        this.sala.adicionar(item);
        this.proximoId = Math.max(this.proximoId, item.id + 1);
      } catch {
        this.descartados.push(item);
      }
    }
  }

  get dinheiro(): number {
    return this.caixa;
  }

  /** Avisa sempre que dinheiro ou itens mudam. Devolve a função que cancela o aviso. */
  aoMudar(ouvinte: () => void): () => void {
    this.ouvintes.add(ouvinte);
    return () => this.ouvintes.delete(ouvinte);
  }

  private avisar(): void {
    for (const ouvinte of this.ouvintes) ouvinte();
  }

  private proibido(itemId: string, coluna: number, linha: number, rotacao: Rotacao, proibidas: readonly Celula[]): boolean {
    const celulas = this.sala.celulasDe(itemId, coluna, linha, rotacao);
    return celulas.some((c) => proibidas.some((p) => p.coluna === c.coluna && p.linha === c.linha));
  }

  /** "proibidas" são células onde não se pode construir agora (onde o personagem está). */
  comprarEColocar(itemId: string, coluna: number, linha: number, rotacao: Rotacao, proibidas: readonly Celula[] = []): Resultado {
    const definicao = this.definicoes.get(itemId);
    if (!definicao) return { ok: false, motivo: 'desconhecido' };
    const motivo = this.sala.motivoDeRecusa(itemId, coluna, linha, rotacao);
    if (motivo) return { ok: false, motivo };
    if (this.proibido(itemId, coluna, linha, rotacao, proibidas)) return { ok: false, motivo: 'proibido' };
    if (this.caixa < definicao.custo) return { ok: false, motivo: 'sem-dinheiro' };
    const item: ItemColocado = { id: this.proximoId++, itemId, coluna, linha, rotacao };
    this.sala.adicionar(item);
    this.caixa -= definicao.custo;
    this.avisar();
    return { ok: true, item };
  }

  /** Muda um item de lugar e/ou rotação, sem custo. */
  mover(id: number, coluna: number, linha: number, rotacao: Rotacao, proibidas: readonly Celula[] = []): Resultado {
    const atual = this.sala.item(id);
    if (!atual) return { ok: false, motivo: 'inexistente' };
    const motivo = this.sala.motivoDeRecusa(atual.itemId, coluna, linha, rotacao, id);
    if (motivo) return { ok: false, motivo };
    if (this.proibido(atual.itemId, coluna, linha, rotacao, proibidas)) return { ok: false, motivo: 'proibido' };
    this.sala.remover(id);
    const novo: ItemColocado = { ...atual, coluna, linha, rotacao };
    this.sala.adicionar(novo);
    this.avisar();
    return { ok: true, item: novo };
  }

  /** Gira o item 90° no mesmo canto; recusa se o novo espaço estiver ocupado. */
  girar(id: number, proibidas: readonly Celula[] = []): Resultado {
    const atual = this.sala.item(id);
    if (!atual) return { ok: false, motivo: 'inexistente' };
    return this.mover(id, atual.coluna, atual.linha, proximaRotacao(atual.rotacao), proibidas);
  }

  /** Remove o item e devolve parte do custo. */
  remover(id: number): Resultado {
    const item = this.sala.item(id);
    if (!item) return { ok: false, motivo: 'inexistente' };
    const definicao = this.definicoes.get(item.itemId);
    this.sala.remover(id);
    this.caixa += Math.floor((definicao?.custo ?? 0) * REEMBOLSO);
    this.avisar();
    return { ok: true, item };
  }

  paraEstado(): EstadoPartida {
    return { dinheiro: this.caixa, sala: { itens: this.sala.itens(), proximoId: this.proximoId } };
  }
}
