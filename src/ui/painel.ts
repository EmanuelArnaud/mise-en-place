import type { DefinicaoItem } from '../jogo/sala';

export type Modo = 'jogar' | 'construir' | 'dia';

export interface AcoesPainel {
  escolherModo(modo: Modo): void;
  escolherItem(itemId: string): void;
  girar(): void;
  mover(): void;
  remover(): void;
  cancelar(): void;
}

export interface EstadoPainel {
  modo: Modo;
  dinheiro: number;
  maoItemId?: string;
  selecionado?: { nome: string };
  mensagem?: string;
  /** Durante o dia de serviço, a troca de modo fica desligada. */
  bloqueado?: boolean;
}

const numero = new Intl.NumberFormat('pt-BR');

function botao(doc: Document, id: string, texto: string, aoClicar: () => void): HTMLButtonElement {
  const elemento = doc.createElement('button');
  elemento.type = 'button';
  elemento.id = id;
  elemento.textContent = texto;
  elemento.addEventListener('click', aoClicar);
  return elemento;
}

/** Interface em HTML sobre o canvas: dinheiro, troca de modo e catálogo de construção. Só usa textContent. */
export class Painel {
  private readonly dinheiro: HTMLElement;
  private readonly btnJogar: HTMLButtonElement;
  private readonly btnConstruir: HTMLButtonElement;
  private readonly btnDia: HTMLButtonElement;
  private readonly catalogo: HTMLElement;
  private readonly btnGirar: HTMLButtonElement;
  private readonly btnMover: HTMLButtonElement;
  private readonly btnRemover: HTMLButtonElement;
  private readonly btnCancelar: HTMLButtonElement;
  private readonly mensagem: HTMLElement;
  private readonly botoesItens = new Map<string, HTMLButtonElement>();

  constructor(
    doc: Document,
    definicoes: readonly DefinicaoItem[],
    categorias: ReadonlyArray<{ id: string; nome: string }>,
    acoes: AcoesPainel,
  ) {
    const raiz = doc.getElementById('ui');
    if (!raiz) throw new Error('Elemento #ui não encontrado no HTML');
    raiz.replaceChildren();

    const hud = doc.createElement('div');
    hud.id = 'hud';
    this.dinheiro = doc.createElement('span');
    this.dinheiro.id = 'hud-dinheiro';
    this.btnJogar = botao(doc, 'btn-jogar', 'Jogar', () => acoes.escolherModo('jogar'));
    this.btnConstruir = botao(doc, 'btn-construir', 'Construir (B)', () => acoes.escolherModo('construir'));
    this.btnDia = botao(doc, 'btn-dia', 'Dia (D)', () => acoes.escolherModo('dia'));
    hud.append(this.dinheiro, this.btnJogar, this.btnConstruir, this.btnDia);

    this.catalogo = doc.createElement('aside');
    this.catalogo.id = 'catalogo';
    this.catalogo.hidden = true;
    const titulo = doc.createElement('h2');
    titulo.textContent = 'Itens';
    this.catalogo.append(titulo);
    for (const categoria of categorias) {
      const itens = definicoes.filter((d) => d.categoriaId === categoria.id);
      if (itens.length === 0) continue;
      const grupo = doc.createElement('h3');
      grupo.textContent = categoria.nome;
      this.catalogo.append(grupo);
      for (const item of itens) {
        const b = botao(doc, `item-${item.id}`, `${item.nome} · ${numero.format(item.custo)}`, () => acoes.escolherItem(item.id));
        b.className = 'item';
        b.dataset['itemId'] = item.id;
        b.dataset['custo'] = String(item.custo);
        this.botoesItens.set(item.id, b);
        this.catalogo.append(b);
      }
    }
    const grade = doc.createElement('div');
    grade.id = 'acoes';
    this.btnGirar = botao(doc, 'btn-girar', 'Girar (R)', acoes.girar);
    this.btnMover = botao(doc, 'btn-mover', 'Mover', acoes.mover);
    this.btnRemover = botao(doc, 'btn-remover', 'Remover', acoes.remover);
    this.btnCancelar = botao(doc, 'btn-cancelar', 'Cancelar (Esc)', acoes.cancelar);
    grade.append(this.btnGirar, this.btnMover, this.btnRemover, this.btnCancelar);
    this.mensagem = doc.createElement('p');
    this.mensagem.id = 'mensagem';
    this.mensagem.setAttribute('role', 'status');
    this.catalogo.append(grade, this.mensagem);

    raiz.append(hud, this.catalogo);
  }

  atualizar(estado: EstadoPainel): void {
    this.dinheiro.textContent = `Dinheiro: ${numero.format(estado.dinheiro)}`;
    this.btnJogar.setAttribute('aria-pressed', String(estado.modo === 'jogar'));
    this.btnConstruir.setAttribute('aria-pressed', String(estado.modo === 'construir'));
    this.btnDia.setAttribute('aria-pressed', String(estado.modo === 'dia'));
    for (const b of [this.btnJogar, this.btnConstruir, this.btnDia]) b.disabled = estado.bloqueado === true;
    this.catalogo.hidden = estado.modo !== 'construir';
    for (const [id, b] of this.botoesItens) {
      b.classList.toggle('ativo', id === estado.maoItemId);
      b.classList.toggle('caro', Number(b.dataset['custo']) > estado.dinheiro);
    }
    const temAlvo = estado.maoItemId !== undefined || estado.selecionado !== undefined;
    this.btnGirar.disabled = !temAlvo;
    this.btnMover.disabled = estado.selecionado === undefined || estado.maoItemId !== undefined;
    this.btnRemover.disabled = estado.selecionado === undefined || estado.maoItemId !== undefined;
    this.btnCancelar.disabled = !temAlvo;
    this.mensagem.textContent =
      estado.mensagem ??
      (estado.maoItemId !== undefined
        ? 'Clique na sala para colocar.'
        : estado.selecionado
          ? `Selecionado: ${estado.selecionado.nome}`
          : 'Escolha um item ou clique em um item da sala.');
  }
}
