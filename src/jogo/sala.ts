import type { Grade } from '../core/caminho';
import type { Celula } from '../core/isometrica';

/** Para que o item serve no dia de serviço. */
export type Funcao = 'mesa' | 'assento' | 'preparo' | 'fogao';

export interface DefinicaoItem {
  id: string;
  nome: string;
  categoriaId: string;
  /** Nome do arquivo do sprite, sem ângulo nem extensão. */
  sprite: string;
  /** Espaço ocupado na grade na rotação 0. */
  colunas: number;
  linhas: number;
  custo: number;
  funcao?: Funcao;
}

export type Rotacao = 0 | 1 | 2 | 3;

export interface ItemColocado {
  id: number;
  itemId: string;
  /** Canto de menor coluna e menor linha do espaço ocupado. */
  coluna: number;
  linha: number;
  rotacao: Rotacao;
}

export type MotivoRecusa = 'fora' | 'ocupado' | 'reservado' | 'desconhecido';

/** Ângulo do sprite em cada rotação. O eixo longo do item alterna a cada giro de 90°. */
export const ANGULOS_ROTACAO = ['SW', 'SE', 'NW', 'NE'] as const;

export function proximaRotacao(rotacao: Rotacao): Rotacao {
  return ((rotacao + 1) % 4) as Rotacao;
}

export class Sala {
  private readonly lista = new Map<number, ItemColocado>();
  private readonly ocupacao = new Map<number, number>(); // chave da célula -> id do item

  constructor(
    readonly colunas: number,
    readonly linhas: number,
    private readonly definicoes: ReadonlyMap<string, DefinicaoItem>,
    /** Células onde nada pode ser construído (a entrada do restaurante). */
    private readonly reservadas: readonly Celula[] = [],
  ) {}

  definicao(itemId: string): DefinicaoItem | undefined {
    return this.definicoes.get(itemId);
  }

  ehReservada(coluna: number, linha: number): boolean {
    return this.reservadas.some((r) => r.coluna === coluna && r.linha === linha);
  }

  /** Espaço ocupado por um item na rotação dada (colunas e linhas trocam em rotações ímpares). */
  tamanho(itemId: string, rotacao: Rotacao): { colunas: number; linhas: number } | undefined {
    const definicao = this.definicoes.get(itemId);
    if (!definicao) return undefined;
    return rotacao % 2 === 0
      ? { colunas: definicao.colunas, linhas: definicao.linhas }
      : { colunas: definicao.linhas, linhas: definicao.colunas };
  }

  private chave(coluna: number, linha: number): number {
    return linha * this.colunas + coluna;
  }

  celulasDe(itemId: string, coluna: number, linha: number, rotacao: Rotacao): Celula[] {
    const tamanho = this.tamanho(itemId, rotacao);
    if (!tamanho) return [];
    const celulas: Celula[] = [];
    for (let l = 0; l < tamanho.linhas; l++) {
      for (let c = 0; c < tamanho.colunas; c++) celulas.push({ coluna: coluna + c, linha: linha + l });
    }
    return celulas;
  }

  itens(): ItemColocado[] {
    return [...this.lista.values()];
  }

  item(id: number): ItemColocado | undefined {
    return this.lista.get(id);
  }

  ocupante(coluna: number, linha: number): ItemColocado | undefined {
    const id = this.ocupacao.get(this.chave(coluna, linha));
    return id === undefined ? undefined : this.lista.get(id);
  }

  /** Por que um item não pode ficar ali (ou null se pode). "ignorarId" libera o espaço do próprio item ao movê-lo. */
  motivoDeRecusa(itemId: string, coluna: number, linha: number, rotacao: Rotacao, ignorarId?: number): MotivoRecusa | null {
    if (!this.tamanho(itemId, rotacao)) return 'desconhecido';
    for (const celula of this.celulasDe(itemId, coluna, linha, rotacao)) {
      if (celula.coluna < 0 || celula.linha < 0 || celula.coluna >= this.colunas || celula.linha >= this.linhas) return 'fora';
    }
    if (this.celulasDe(itemId, coluna, linha, rotacao).some((c) => this.ehReservada(c.coluna, c.linha))) return 'reservado';
    for (const celula of this.celulasDe(itemId, coluna, linha, rotacao)) {
      const ocupante = this.ocupante(celula.coluna, celula.linha);
      if (ocupante && ocupante.id !== ignorarId) return 'ocupado';
    }
    return null;
  }

  /** Coloca um item já validado; falha se houver conflito. */
  adicionar(item: ItemColocado): void {
    const motivo = this.motivoDeRecusa(item.itemId, item.coluna, item.linha, item.rotacao, item.id);
    if (motivo || this.lista.has(item.id)) throw new Error(`Não foi possível colocar o item ${item.id}: ${motivo ?? 'id repetido'}`);
    this.lista.set(item.id, item);
    for (const c of this.celulasDe(item.itemId, item.coluna, item.linha, item.rotacao)) {
      this.ocupacao.set(this.chave(c.coluna, c.linha), item.id);
    }
  }

  remover(id: number): ItemColocado | undefined {
    const item = this.lista.get(id);
    if (!item) return undefined;
    for (const c of this.celulasDe(item.itemId, item.coluna, item.linha, item.rotacao)) {
      this.ocupacao.delete(this.chave(c.coluna, c.linha));
    }
    this.lista.delete(id);
    return item;
  }

  /** Grade para a busca de caminho; "proibidas" são células extras tratadas como bloqueadas. */
  grade(proibidas: readonly Celula[] = []): Grade {
    const extras = new Set(proibidas.map((c) => this.chave(c.coluna, c.linha)));
    return {
      colunas: this.colunas,
      linhas: this.linhas,
      bloqueada: (coluna, linha) => this.ocupacao.has(this.chave(coluna, linha)) || extras.has(this.chave(coluna, linha)),
    };
  }
}
