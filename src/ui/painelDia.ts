import { SERVICO } from '../config/jogo';
import type { Requisito } from '../jogo/planejamento';
import type { DefinicaoMenu, Papel } from '../jogo/tipos';

export interface AcoesDia {
  escolherPapel(papel: Papel): void;
  alternarMenu(menuId: string): void;
  comprar(menuId: string, quantidade: number): void;
  comecar(): void;
  abrir(): void;
  fecharDia(): void;
}

export interface EstadoPlanejamento {
  visivel: boolean;
  numero: number;
  papel: Papel;
  escolhidos: readonly string[];
  estoque: Readonly<Record<string, number>>;
  dinheiro: number;
  requisitos: readonly Requisito[];
  mensagem?: string;
}

export interface LinhaPedido {
  id: number;
  menu: string;
  estado: string;
  etapas: Array<{ nome: string; estado: 'pendente' | 'cozinhando' | 'pronta' }>;
}

export interface EstadoServicoUI {
  visivel: boolean;
  fase: 'preparo' | 'servico' | 'encerrado';
  tempo: string;
  atendidos: number;
  perdidos: number;
  receita: number;
  pedidos: LinhaPedido[];
  dica: string;
}

export interface ResumoDia {
  numero: number;
  chegaram: number;
  atendidos: number;
  perdidos: Record<string, number>;
  receita: number;
  porcoesRestantes: number;
  dinheiro: number;
}

const numero = new Intl.NumberFormat('pt-BR');
const ROTULO_PAPEL: Record<Papel, string> = { cozinha: 'Cozinha', salao: 'Salão' };
const ROTULO_FASE = { preparo: 'Pré-preparo', servico: 'Serviço', encerrado: 'Fechamento' } as const;
const SIMBOLO_ETAPA = { pendente: '·', cozinhando: '▶', pronta: '✓' } as const;

function el<K extends keyof HTMLElementTagNameMap>(doc: Document, tag: K, id?: string, texto?: string): HTMLElementTagNameMap[K] {
  const e = doc.createElement(tag);
  if (id) e.id = id;
  if (texto !== undefined) e.textContent = texto;
  return e;
}

function botao(doc: Document, id: string, texto: string, aoClicar: () => void): HTMLButtonElement {
  const b = el(doc, 'button', id, texto);
  b.type = 'button';
  b.addEventListener('click', aoClicar);
  return b;
}

/** Interface em HTML do dia de serviço: planejamento, HUD do serviço, fila de pedidos e resumo. Só usa textContent. */
export class PainelDia {
  private readonly planejamento: HTMLElement;
  private readonly servicoHud: HTMLElement;
  private readonly pedidos: HTMLElement;
  private readonly resumo: HTMLElement;
  private readonly titulo: HTMLElement;
  private readonly btnPapel = new Map<Papel, HTMLButtonElement>();
  private readonly btnMenu = new Map<string, HTMLButtonElement>();
  private readonly compras: HTMLElement;
  private readonly requisitos: HTMLElement;
  private readonly btnComecar: HTMLButtonElement;
  private readonly mensagem: HTMLElement;
  private readonly fase: HTMLElement;
  private readonly contadores: HTMLElement;
  private readonly btnAbrir: HTMLButtonElement;
  private readonly lista: HTMLElement;
  private readonly dica: HTMLElement;

  constructor(
    private readonly doc: Document,
    private readonly menus: readonly DefinicaoMenu[],
    private readonly temas: ReadonlyArray<{ id: string; nome: string }>,
    private readonly acoes: AcoesDia,
  ) {
    const raiz = doc.getElementById('ui');
    if (!raiz) throw new Error('Elemento #ui não encontrado no HTML');
    this.planejamento = el(doc, 'aside', 'planejamento');
    this.servicoHud = el(doc, 'div', 'servico-hud');
    this.pedidos = el(doc, 'aside', 'pedidos');
    this.resumo = el(doc, 'div', 'resumo');
    this.titulo = el(doc, 'h2', 'dia-titulo');
    this.compras = el(doc, 'div', 'compras');
    this.requisitos = el(doc, 'ul', 'requisitos');
    this.mensagem = el(doc, 'p', 'mensagem-dia');
    this.fase = el(doc, 'span', 'fase-servico');
    this.contadores = el(doc, 'span', 'contadores');
    this.lista = el(doc, 'ul', 'lista-pedidos');
    this.dica = el(doc, 'p', 'dica-papel');

    // planejamento
    this.planejamento.hidden = true;
    const funcao = el(doc, 'div', 'papeis');
    for (const papel of ['cozinha', 'salao'] as const) {
      const b = botao(doc, `papel-${papel}`, ROTULO_PAPEL[papel], () => acoes.escolherPapel(papel));
      this.btnPapel.set(papel, b);
      funcao.append(b);
    }
    const cardapio = el(doc, 'div', 'cardapio');
    for (const tema of temas) {
      const doTema = menus.filter((m) => m.temaId === tema.id);
      if (doTema.length === 0) continue;
      cardapio.append(el(doc, 'h3', undefined, tema.nome));
      for (const menu of doTema) {
        const b = botao(doc, `menu-${menu.id}`, `${menu.entrada} · ${menu.pratoPrincipal} · ${menu.sobremesa}`, () => acoes.alternarMenu(menu.id));
        b.className = 'menu';
        this.btnMenu.set(menu.id, b);
        cardapio.append(b);
      }
    }
    this.btnComecar = botao(doc, 'btn-comecar', 'Começar o dia', acoes.comecar);
    // o que falta para abrir e o botão ficam sempre à vista, no pé do painel
    const rodape = el(doc, 'div', 'rodape-dia');
    rodape.append(el(doc, 'h3', undefined, 'Para abrir'), this.requisitos, this.btnComecar, this.mensagem);
    this.planejamento.append(
      this.titulo,
      el(doc, 'h3', undefined, 'Sua função'),
      funcao,
      el(doc, 'h3', undefined, `Cardápio (escolha ${SERVICO.maxMenus} menus)`),
      cardapio,
      el(doc, 'h3', undefined, 'Compras'),
      this.compras,
      rodape,
    );

    // serviço: barra no alto, fila de pedidos e dica
    this.servicoHud.hidden = true;
    this.btnAbrir = botao(doc, 'btn-abrir', 'Abrir agora', acoes.abrir);
    this.servicoHud.append(this.fase, this.contadores, this.btnAbrir);
    this.pedidos.hidden = true;
    this.pedidos.append(el(doc, 'h2', undefined, 'Pedidos'), this.lista, this.dica);

    // resumo do dia
    this.resumo.hidden = true;

    raiz.append(this.planejamento, this.servicoHud, this.pedidos, this.resumo);
  }

  atualizarPlanejamento(estado: EstadoPlanejamento): void {
    this.planejamento.hidden = !estado.visivel;
    if (!estado.visivel) return;
    this.titulo.textContent = `Dia ${estado.numero}`;
    for (const [papel, b] of this.btnPapel) b.setAttribute('aria-pressed', String(papel === estado.papel));
    for (const [id, b] of this.btnMenu) b.setAttribute('aria-pressed', String(estado.escolhidos.includes(id)));

    this.compras.replaceChildren();
    if (estado.escolhidos.length === 0) this.compras.append(el(this.doc, 'p', undefined, 'Escolha os menus para comprar ingredientes.'));
    for (const id of estado.escolhidos) {
      const menu = this.menus.find((m) => m.id === id);
      if (!menu) continue;
      const linha = el(this.doc, 'div');
      linha.className = 'compra';
      const nome = el(this.doc, 'span', undefined, `${menu.nome} · estoque ${estado.estoque[id] ?? 0}`);
      linha.append(nome);
      for (const q of SERVICO.porcoesPorCompra) {
        const custo = q * menu.custoPorcao;
        const b = botao(this.doc, `comprar-${id}-${q}`, `+${q} (${numero.format(custo)})`, () => this.acoes.comprar(id, q));
        b.classList.toggle('caro', custo > estado.dinheiro);
        linha.append(b);
      }
      this.compras.append(linha);
    }

    this.requisitos.replaceChildren();
    for (const r of estado.requisitos) {
      const item = el(this.doc, 'li', `req-${r.id}`, `${r.ok ? '✓' : '✗'} ${r.texto}`);
      item.className = r.ok ? 'ok' : 'falta';
      item.dataset['ok'] = String(r.ok);
      this.requisitos.append(item);
    }
    this.btnComecar.disabled = !estado.requisitos.every((r) => r.ok);
    this.mensagem.textContent = estado.mensagem ?? '';
  }

  atualizarServico(estado: EstadoServicoUI): void {
    this.servicoHud.hidden = !estado.visivel;
    this.pedidos.hidden = !estado.visivel;
    if (!estado.visivel) return;
    this.fase.textContent = `${ROTULO_FASE[estado.fase]} · ${estado.tempo}`;
    this.contadores.textContent = `Atendidos ${estado.atendidos} · Perdidos ${estado.perdidos} · Receita ${numero.format(estado.receita)}`;
    this.btnAbrir.hidden = estado.fase !== 'preparo';
    this.lista.replaceChildren();
    for (const p of estado.pedidos) {
      const etapas = p.etapas.map((e) => `${e.nome} ${SIMBOLO_ETAPA[e.estado]}`).join('  ');
      const estadoTexto = p.estado === 'pronto' ? ' · pronto para levar' : p.estado === 'retirado' ? ' · a caminho' : '';
      this.lista.append(el(this.doc, 'li', undefined, `#${p.id} ${p.menu}: ${etapas}${estadoTexto}`));
    }
    if (estado.pedidos.length === 0) this.lista.append(el(this.doc, 'li', undefined, 'Nenhum pedido agora.'));
    this.dica.textContent = estado.dica;
  }

  mostrarResumo(resumo: ResumoDia | undefined): void {
    this.resumo.hidden = resumo === undefined;
    if (!resumo) return;
    this.resumo.replaceChildren();
    const caixa = el(this.doc, 'div', 'resumo-caixa');
    const perdidos = Object.values(resumo.perdidos).reduce((s, n) => s + n, 0);
    const linhas: Array<[string, string]> = [
      ['Clientes que chegaram', String(resumo.chegaram)],
      ['Atendidos', String(resumo.atendidos)],
      ['Perdidos', `${perdidos} (sem lugar ${resumo.perdidos['sem-lugar'] ?? 0}, sem ingredientes ${resumo.perdidos['sem-estoque'] ?? 0}, impaciência ${resumo.perdidos['impaciencia'] ?? 0}, na hora de fechar ${resumo.perdidos['encerramento'] ?? 0})`],
      ['Receita do dia', numero.format(resumo.receita)],
      ['Porções que sobraram', String(resumo.porcoesRestantes)],
      ['Dinheiro agora', numero.format(resumo.dinheiro)],
    ];
    const lista = el(this.doc, 'dl');
    for (const [rotulo, valor] of linhas) {
      lista.append(el(this.doc, 'dt', undefined, rotulo), el(this.doc, 'dd', undefined, valor));
    }
    caixa.append(el(this.doc, 'h2', undefined, `Fim do dia ${resumo.numero}`), lista, botao(this.doc, 'btn-fechar-dia', 'Fechar o dia', this.acoes.fecharDia));
    this.resumo.append(caixa);
  }
}
