import { REEMBOLSO, SERVICO } from '../config/jogo';
import type { Celula } from '../core/isometrica';
import { proximaRotacao, Sala, type DefinicaoItem, type ItemColocado, type MotivoRecusa, type Rotacao } from './sala';
import type { DefinicaoMenu, Papel } from './tipos';

export interface DiaEstado {
  /** Número do dia em andamento (começa em 1 e sobe a cada dia concluído). */
  numero: number;
  papel: Papel;
  menusEscolhidos: string[];
  /** Porções de ingredientes em estoque, por menu. */
  estoque: Record<string, number>;
}

export interface EstadoPartida {
  dinheiro: number;
  sala: { itens: ItemColocado[]; proximoId: number };
  dia: DiaEstado;
}

export type Recusa = MotivoRecusa | 'sem-dinheiro' | 'proibido' | 'inexistente';
export type Resultado = { ok: true; item: ItemColocado } | { ok: false; motivo: Recusa };
export type ResultadoPlanejamento = { ok: true } | { ok: false; motivo: 'sem-dinheiro' | 'menu-inexistente' | 'menu-nao-escolhido' | 'limite-de-menus' };

/** Dinheiro, sala e planejamento do dia do jogador, com as regras de construir, comprar e escolher. */
export class Partida {
  readonly sala: Sala;
  /** Itens do save que não puderam ser restaurados (removido dos dados, fora da sala, sobreposto ou na entrada). */
  readonly descartados: ItemColocado[] = [];
  private caixa: number;
  private proximoId: number;
  private readonly diaAtual: DiaEstado;
  private readonly ouvintes = new Set<() => void>();

  constructor(
    private readonly definicoes: ReadonlyMap<string, DefinicaoItem>,
    private readonly menus: ReadonlyMap<string, DefinicaoMenu>,
    estado: EstadoPartida,
    colunas: number,
    linhas: number,
    reservadas: readonly Celula[] = [],
  ) {
    this.sala = new Sala(colunas, linhas, definicoes, reservadas);
    this.caixa = estado.dinheiro;
    this.proximoId = estado.sala.proximoId;
    for (const item of estado.sala.itens) {
      try {
        this.sala.adicionar(item);
        this.proximoId = Math.max(this.proximoId, item.id + 1);
      } catch {
        this.descartados.push(item);
        // nunca perde dinheiro em silêncio: o item descartado é reembolsado
        this.caixa += Math.floor((definicoes.get(item.itemId)?.custo ?? 0) * REEMBOLSO);
      }
    }
    const escolhidos = estado.dia.menusEscolhidos.filter((id) => menus.has(id)).slice(0, SERVICO.maxMenus);
    const estoque: Record<string, number> = {};
    for (const [id, porcoes] of Object.entries(estado.dia.estoque)) if (menus.has(id)) estoque[id] = porcoes;
    this.diaAtual = { numero: estado.dia.numero, papel: estado.dia.papel, menusEscolhidos: escolhidos, estoque };
  }

  get dinheiro(): number {
    return this.caixa;
  }

  get dia(): Readonly<DiaEstado> {
    return this.diaAtual;
  }

  /** Avisa sempre que dinheiro, itens ou planejamento mudam. Devolve a função que cancela o aviso. */
  aoMudar(ouvinte: () => void): () => void {
    this.ouvintes.add(ouvinte);
    return () => this.ouvintes.delete(ouvinte);
  }

  private avisar(): void {
    for (const ouvinte of this.ouvintes) ouvinte();
  }

  // ---------- construção ----------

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

  // ---------- planejamento do dia ----------

  definirPapel(papel: Papel): void {
    if (this.diaAtual.papel === papel) return;
    this.diaAtual.papel = papel;
    this.avisar();
  }

  /** Escolhe ou tira um menu do cardápio do dia (no máximo 3). O estoque do menu é mantido. */
  alternarMenu(menuId: string): ResultadoPlanejamento {
    if (!this.menus.has(menuId)) return { ok: false, motivo: 'menu-inexistente' };
    const escolhidos = this.diaAtual.menusEscolhidos;
    const posicao = escolhidos.indexOf(menuId);
    if (posicao >= 0) {
      escolhidos.splice(posicao, 1);
    } else {
      if (escolhidos.length >= SERVICO.maxMenus) return { ok: false, motivo: 'limite-de-menus' };
      escolhidos.push(menuId);
    }
    this.avisar();
    return { ok: true };
  }

  /** Compra porções de ingredientes de um menu escolhido, gastando dinheiro. */
  comprarPorcoes(menuId: string, quantidade: number): ResultadoPlanejamento {
    const menu = this.menus.get(menuId);
    if (!menu) return { ok: false, motivo: 'menu-inexistente' };
    if (!this.diaAtual.menusEscolhidos.includes(menuId)) return { ok: false, motivo: 'menu-nao-escolhido' };
    const custo = menu.custoPorcao * quantidade;
    if (this.caixa < custo) return { ok: false, motivo: 'sem-dinheiro' };
    this.caixa -= custo;
    this.diaAtual.estoque[menuId] = (this.diaAtual.estoque[menuId] ?? 0) + quantidade;
    this.avisar();
    return { ok: true };
  }

  porcoes(menuId: string): number {
    return this.diaAtual.estoque[menuId] ?? 0;
  }

  /** Usa uma porção do estoque. Devolve false se não houver. */
  consumirPorcao(menuId: string): boolean {
    if (this.porcoes(menuId) <= 0) return false;
    this.diaAtual.estoque[menuId] = this.porcoes(menuId) - 1;
    this.avisar();
    return true;
  }

  /** Entra dinheiro de vendas. */
  receber(valor: number): void {
    this.caixa += valor;
    this.avisar();
  }

  /** Fecha o dia: o próximo passa a ser o dia seguinte. O estoque que sobrou continua para o próximo dia. */
  concluirDia(): void {
    this.diaAtual.numero += 1;
    this.avisar();
  }

  paraEstado(): EstadoPartida {
    return {
      dinheiro: this.caixa,
      sala: { itens: this.sala.itens(), proximoId: this.proximoId },
      dia: { ...this.diaAtual, menusEscolhidos: [...this.diaAtual.menusEscolhidos], estoque: { ...this.diaAtual.estoque } },
    };
  }
}
