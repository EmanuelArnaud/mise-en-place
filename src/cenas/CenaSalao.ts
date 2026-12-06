import Phaser from 'phaser';
import { publicarProgresso } from '../app/estado';
import type { Contexto } from '../app/iniciar';
import { ARTE, ENTRADA, ESCALA_SPRITE, SALA, SERVICO, VELOCIDADE_PERSONAGEM } from '../config/jogo';
import { buscarCaminho, celulaLivreMaisProxima } from '../core/caminho';
import { celulaNoPonto, gradeParaMundo, losango, profundidade, type Celula, type Ponto } from '../core/isometrica';
import { calcularEnquadramento } from '../core/tela';
import { criarAleatorio } from '../jogo/aleatorio';
import type { Partida, Recusa } from '../jogo/partida';
import { podeComecar, verificarRequisitos } from '../jogo/planejamento';
import { ANGULOS_ROTACAO, proximaRotacao, type DefinicaoItem, type ItemColocado, type Rotacao } from '../jogo/sala';
import { Servico, type Cliente } from '../jogo/servico';
import type { Papel } from '../jogo/tipos';
import { Painel, type Modo } from '../ui/painel';
import { PainelDia } from '../ui/painelDia';

/** Distância do centro da base de um objeto até o fundo do sprite, em fração da largura (geometria da arte do Kenney). */
const ANCORA_K = ARTE.celulaAltura / 2 / ARTE.celulaLargura;
const PASTA_ARTE = 'assets/kenney/furniture/';
const ANGULO_PAREDE_ESQUERDA = 'SE';
const ANGULO_PAREDE_DIREITA = 'SW';
const PROFUNDIDADE_PISO = -1000;
const PROFUNDIDADE_PAREDE = -500;
const PROFUNDIDADE_REALCE = 900;
const PROFUNDIDADE_DIA = 950;
const PROFUNDIDADE_FANTASMA = 1000;
/** Escurece o piso de madeira do pack para os móveis, que têm a mesma cor, se destacarem. */
const COR_PISO = 0xa38a6c;
const FONTE = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
const CORES_CLIENTES = [0xc0574f, 0x7c5aa6, 0xd18b3a, 0x3f8f8f, 0xa8a8b3, 0x9b6b4a];
const NOMES_ETAPA = { entrada: 'entrada', prato: 'prato', sobremesa: 'sobremesa' } as const;

const TEXTO_RECUSA: Record<Recusa, string> = {
  fora: 'Fora da sala.',
  ocupado: 'Esse espaço está ocupado.',
  reservado: 'A entrada precisa ficar livre.',
  'sem-dinheiro': 'Dinheiro insuficiente.',
  proibido: 'O personagem está nesse lugar.',
  desconhecido: 'Item inválido.',
  inexistente: 'Item inválido.',
};

interface Mao {
  itemId: string;
  rotacao: Rotacao;
  /** Presente quando um item já colocado está sendo movido (sem custo). */
  movendoId?: number;
}

interface FiguraCliente {
  figura: Phaser.GameObjects.Container;
  balao: Phaser.GameObjects.Text;
}

function formatarTempo(segundos: number): string {
  const total = Math.ceil(segundos);
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;
}

/**
 * Salão do restaurante: piso e paredes fixos, itens que o jogador compra, move, gira e remove,
 * um personagem que anda sozinho até a célula clicada e o dia de serviço, com clientes e um
 * ajudante automático para a função que o jogador não escolheu.
 */
export class CenaSalao extends Phaser.Scene {
  private contexto!: Contexto;
  private partida!: Partida;
  private painel!: Painel;
  private painelDia!: PainelDia;
  private definicoes = new Map<string, DefinicaoItem>();

  private modo: Modo = 'jogar';
  private mao?: Mao;
  private selecionadoId?: number;
  private mensagem?: string;
  private mensagemDia?: string;
  private celulaHover?: Celula;

  private spritesItens = new Map<number, { sprite: Phaser.GameObjects.Image; chave: string }>();
  private fantasma?: Phaser.GameObjects.Image;
  private realces?: Phaser.GameObjects.Graphics;
  private boneco?: Phaser.GameObjects.Container;

  private posicao: Celula = { coluna: 0, linha: 0 }; // fracionária durante o movimento
  private caminho: Celula[] = [];
  private ultimaCelulaPublicada = '';

  // dia de serviço
  private servico?: Servico;
  private velocidadeTempo = 1;
  private figurasClientes = new Map<number, FiguraCliente>();
  private figuraAjudante?: Phaser.GameObjects.Container;
  private graficosDia?: Phaser.GameObjects.Graphics;
  private resumoMostrado = false;
  private ultimaAtualizacaoUI = 0;

  constructor() {
    super('CenaSalao');
  }

  init(): void {
    this.contexto = this.registry.get('contexto') as Contexto;
    this.partida = this.contexto.partida;
    this.definicoes = new Map(this.contexto.definicoesItens);
    // "?velocidade=N" acelera o relógio do dia (de 1 a 20), para testar sem esperar minutos
    const pedida = Number(new URLSearchParams(window.location.search).get('velocidade'));
    this.velocidadeTempo = Number.isFinite(pedida) && pedida >= 1 && pedida <= 20 ? pedida : 1;
  }

  preload(): void {
    const base = this.contexto.baseUrl.endsWith('/') ? this.contexto.baseUrl : `${this.contexto.baseUrl}/`;
    this.load.setPath(`${base}${PASTA_ARTE}`);
    this.load.on('loaderror', (arquivo: { src: string }) => console.error('Falha ao carregar', arquivo.src));
    for (const definicao of this.definicoes.values()) {
      for (const angulo of ANGULOS_ROTACAO) this.load.image(`${definicao.sprite}_${angulo}`, `${definicao.sprite}_${angulo}.png`);
    }
    for (const nome of ['floorFull_SE', 'wall_SE', 'wall_SW', 'wallWindow_SE', 'wallWindow_SW', 'wallDoorway_SE']) {
      this.load.image(nome, `${nome}.png`);
    }
  }

  create(): void {
    this.desenharSala();
    this.criarBoneco();
    this.realces = this.add.graphics().setDepth(PROFUNDIDADE_REALCE);
    this.fantasma = this.add.image(0, 0, 'floorFull_SE').setVisible(false).setAlpha(0.65).setDepth(PROFUNDIDADE_FANTASMA);

    for (const item of this.partida.sala.itens()) this.sincronizarItem(item);
    this.painel = new Painel(document, [...this.definicoes.values()], this.contexto.dados.categorias, {
      escolherModo: (m) => this.escolherModo(m),
      escolherItem: (id) => this.escolherItem(id),
      girar: () => this.girar(),
      mover: () => this.mover(),
      remover: () => this.remover(),
      cancelar: () => this.cancelar(),
    });
    this.painelDia = new PainelDia(document, [...this.contexto.definicoesMenus.values()], this.contexto.dados.temas, {
      escolherPapel: (papel) => this.escolherPapel(papel),
      alternarMenu: (id) => this.alternarMenu(id),
      comprar: (id, q) => this.comprar(id, q),
      comecar: () => this.iniciarDia(),
      abrir: () => this.servico?.abrir(),
      fecharDia: () => this.fecharDia(),
    });

    const aoMudar = this.partida.aoMudar(() => this.aoMudarPartida());
    this.input.mouse?.disableContextMenu();
    this.input.on('pointermove', (p: Phaser.Input.Pointer) => {
      this.celulaHover = this.celulaDoPonteiro(p);
      this.desenharRealces();
    });
    this.input.on('pointerdown', (p: Phaser.Input.Pointer) => {
      if (p.rightButtonDown()) this.cancelar();
      else this.clicar(this.celulaDoPonteiro(p));
    });
    const teclado = this.input.keyboard;
    teclado?.on('keydown-R', () => this.girar());
    teclado?.on('keydown-B', () => this.escolherModo(this.modo === 'construir' ? 'jogar' : 'construir'));
    teclado?.on('keydown-D', () => this.escolherModo(this.modo === 'dia' ? 'jogar' : 'dia'));
    teclado?.on('keydown-ESC', () => this.cancelar());
    teclado?.on('keydown-DELETE', () => this.remover());

    this.aplicarTela();
    this.scale.on('resize', this.aplicarTela, this);
    this.events.once('shutdown', () => {
      aoMudar();
      this.scale.off('resize', this.aplicarTela, this);
    });
    this.atualizarTudo();
  }

  // ---------- desenho da sala ----------

  /** Posiciona um sprite pelo centro do seu espaço na grade (pode ser fracionário). */
  private ancorar(sprite: Phaser.GameObjects.Image, textura: string, colunaCentro: number, linhaCentro: number): void {
    const centro = gradeParaMundo(colunaCentro, linhaCentro);
    sprite.setTexture(textura);
    sprite.setOrigin(0.5, 1 - (ANCORA_K * sprite.width) / sprite.height);
    sprite.setScale(ESCALA_SPRITE);
    sprite.setPosition(centro.x, centro.y);
  }

  private desenharSala(): void {
    for (let j = 0; j < SALA.linhas / 2; j++) {
      for (let i = 0; i < SALA.colunas / 2; i++) {
        const piso = this.add.image(0, 0, 'floorFull_SE').setDepth(PROFUNDIDADE_PISO).setTint(COR_PISO);
        this.ancorar(piso, 'floorFull_SE', 2 * i + 0.5, 2 * j + 0.5);
      }
    }
    const esquerda = ['wall', 'wallWindow', 'wallDoorway', 'wall'];
    esquerda.forEach((tipo, k) => {
      const nome = `${tipo}_${ANGULO_PAREDE_ESQUERDA}`;
      this.ancorar(this.add.image(0, 0, nome).setDepth(PROFUNDIDADE_PAREDE), nome, -0.5, 2 * k + 0.5);
    });
    const direita = ['wall', 'wallWindow', 'wall', 'wallWindow', 'wall'];
    direita.forEach((tipo, k) => {
      const nome = `${tipo}_${ANGULO_PAREDE_DIREITA}`;
      this.ancorar(this.add.image(0, 0, nome).setDepth(PROFUNDIDADE_PAREDE), nome, 2 * k + 0.5, -0.5);
    });
  }

  /** Boneco simples desenhado em código: sombra, corpo, cabeça e, opcionalmente, chapéu de cozinheiro. */
  private criarFigura(cor: number, chapeu: boolean): Phaser.GameObjects.Container {
    const g = this.add.graphics();
    g.fillStyle(0x000000, 0.25).fillEllipse(0, 0, 34, 14);
    g.fillStyle(cor, 1).fillRoundedRect(-14, -48, 28, 40, 8);
    g.fillStyle(0xf1c9a0, 1).fillCircle(0, -58, 11);
    if (chapeu) g.fillStyle(0xffffff, 1).fillRoundedRect(-9, -76, 18, 12, 4);
    return this.add.container(0, 0, [g]);
  }

  private criarBoneco(): void {
    this.boneco = this.criarFigura(0x4a6fa5, true);
    this.posicao = celulaLivreMaisProxima(this.partida.sala.grade(), { coluna: SALA.colunas - 2, linha: SALA.linhas - 2 }) ?? { coluna: 0, linha: 0 };
    this.atualizarBoneco();
  }

  private atualizarBoneco(): void {
    const ponto = gradeParaMundo(this.posicao.coluna, this.posicao.linha);
    this.boneco?.setPosition(ponto.x, ponto.y).setDepth(profundidade(this.posicao.coluna, this.posicao.linha));
  }

  private chaveSprite(item: ItemColocado): string {
    return `${item.itemId}|${item.coluna}|${item.linha}|${item.rotacao}`;
  }

  /** Cria ou atualiza o sprite de um item colocado. */
  private sincronizarItem(item: ItemColocado): void {
    const definicao = this.definicoes.get(item.itemId);
    const tamanho = this.partida.sala.tamanho(item.itemId, item.rotacao);
    if (!definicao || !tamanho) return;
    const existente = this.spritesItens.get(item.id);
    if (existente?.chave === this.chaveSprite(item)) return;
    const sprite = existente?.sprite ?? this.add.image(0, 0, `${definicao.sprite}_SW`);
    this.ancorar(sprite, `${definicao.sprite}_${ANGULOS_ROTACAO[item.rotacao]}`, item.coluna + (tamanho.colunas - 1) / 2, item.linha + (tamanho.linhas - 1) / 2);
    sprite.setDepth(profundidade(item.coluna, item.linha, tamanho.colunas, tamanho.linhas));
    this.spritesItens.set(item.id, { sprite, chave: this.chaveSprite(item) });
  }

  private aoMudarPartida(): void {
    const atuais = new Set(this.partida.sala.itens().map((i) => i.id));
    for (const [id, { sprite }] of this.spritesItens) {
      if (!atuais.has(id)) {
        sprite.destroy();
        this.spritesItens.delete(id);
      }
    }
    for (const item of this.partida.sala.itens()) this.sincronizarItem(item);
    if (this.selecionadoId !== undefined && !atuais.has(this.selecionadoId)) this.selecionadoId = undefined;
    void this.contexto.salvarPartida().catch((erro) => console.error('Falha ao salvar', erro));
    this.atualizarTudo();
  }

  // ---------- entrada ----------

  private celulaDoPonteiro(p: Phaser.Input.Pointer): Celula | undefined {
    const mundo = this.cameras.main.getWorldPoint(p.x, p.y);
    const celula = celulaNoPonto(mundo.x, mundo.y);
    const dentro = celula.coluna >= 0 && celula.linha >= 0 && celula.coluna < SALA.colunas && celula.linha < SALA.linhas;
    return dentro ? celula : undefined;
  }

  private celulaAtual(): Celula {
    return { coluna: Math.round(this.posicao.coluna) + 0, linha: Math.round(this.posicao.linha) + 0 };
  }

  private clicar(celula: Celula | undefined): void {
    this.mensagem = undefined;
    if (this.servico) {
      if (celula) this.servico.comandarJogador(celula);
    } else if (this.modo === 'jogar' || this.modo === 'dia') {
      if (celula) this.irPara(celula);
    } else if (this.mao) {
      if (celula) this.colocar(celula);
    } else {
      this.selecionadoId = celula ? this.partida.sala.ocupante(celula.coluna, celula.linha)?.id : undefined;
    }
    this.atualizarTudo();
  }

  private irPara(destino: Celula): void {
    const caminho = buscarCaminho(this.partida.sala.grade(), this.celulaAtual(), destino, { ate: 'adjacente' });
    if (!caminho) return;
    this.caminho = caminho.slice(1);
  }

  private colocar(celula: Celula): void {
    const mao = this.mao;
    if (!mao) return;
    const proibidas = [this.celulaAtual()];
    const resultado =
      mao.movendoId !== undefined
        ? this.partida.mover(mao.movendoId, celula.coluna, celula.linha, mao.rotacao, proibidas)
        : this.partida.comprarEColocar(mao.itemId, celula.coluna, celula.linha, mao.rotacao, proibidas);
    if (!resultado.ok) {
      this.mensagem = TEXTO_RECUSA[resultado.motivo];
    } else if (mao.movendoId !== undefined) {
      this.mao = undefined;
      this.selecionadoId = resultado.item.id;
    }
  }

  // ---------- ações do painel e do teclado ----------

  private escolherModo(modo: Modo): void {
    if (this.servico || modo === this.modo) return;
    this.modo = modo;
    this.mao = undefined;
    this.selecionadoId = undefined;
    this.mensagem = undefined;
    this.mensagemDia = undefined;
    if (modo === 'construir') {
      this.caminho = []; // o personagem para na célula mais próxima
      this.posicao = this.celulaAtual();
      this.atualizarBoneco();
    }
    this.atualizarTudo();
  }

  private escolherItem(itemId: string): void {
    if (this.modo !== 'construir') return;
    this.mao = { itemId, rotacao: 0 };
    this.selecionadoId = undefined;
    this.mensagem = undefined;
    this.atualizarTudo();
  }

  private girar(): void {
    if (this.modo !== 'construir') return;
    if (this.mao) {
      this.mao = { ...this.mao, rotacao: proximaRotacao(this.mao.rotacao) };
    } else if (this.selecionadoId !== undefined) {
      const resultado = this.partida.girar(this.selecionadoId, [this.celulaAtual()]);
      this.mensagem = resultado.ok ? undefined : TEXTO_RECUSA[resultado.motivo];
    }
    this.atualizarTudo();
  }

  private mover(): void {
    const item = this.selecionadoId === undefined ? undefined : this.partida.sala.item(this.selecionadoId);
    if (this.modo !== 'construir' || !item) return;
    this.mao = { itemId: item.itemId, rotacao: item.rotacao, movendoId: item.id };
    this.mensagem = undefined;
    this.atualizarTudo();
  }

  private remover(): void {
    if (this.modo !== 'construir' || this.mao || this.selecionadoId === undefined) return;
    this.partida.remover(this.selecionadoId);
    this.selecionadoId = undefined;
    this.mensagem = undefined;
    this.atualizarTudo();
  }

  private cancelar(): void {
    this.mao = undefined;
    this.selecionadoId = undefined;
    this.mensagem = undefined;
    this.atualizarTudo();
  }

  // ---------- planejamento do dia ----------

  private escolherPapel(papel: Papel): void {
    if (this.servico) return;
    this.partida.definirPapel(papel);
  }

  private alternarMenu(menuId: string): void {
    if (this.servico) return;
    const resultado = this.partida.alternarMenu(menuId);
    this.mensagemDia = resultado.ok ? undefined : `Só dá para escolher ${SERVICO.maxMenus} menus. Tire um antes.`;
    this.atualizarTudo();
  }

  private comprar(menuId: string, quantidade: number): void {
    if (this.servico) return;
    const resultado = this.partida.comprarPorcoes(menuId, quantidade);
    this.mensagemDia = resultado.ok ? undefined : 'Dinheiro insuficiente.';
    this.atualizarTudo();
  }

  // ---------- dia de serviço ----------

  private iniciarDia(): void {
    if (this.servico) return;
    if (!podeComecar(verificarRequisitos(this.partida, ENTRADA.aparece))) {
      this.mensagemDia = 'Ainda faltam requisitos para abrir.';
      this.atualizarTudo();
      return;
    }
    const menus = this.partida.dia.menusEscolhidos.flatMap((id) => {
      const menu = this.contexto.definicoesMenus.get(id);
      return menu ? [menu] : [];
    });
    this.caminho = [];
    this.posicao = this.celulaAtual();
    this.mao = undefined;
    this.selecionadoId = undefined;
    this.mensagemDia = undefined;
    this.modo = 'dia';
    this.servico = new Servico({
      sala: this.partida.sala,
      menus,
      papel: this.partida.dia.papel,
      jogadorInicial: this.celulaAtual(),
      aleatorio: criarAleatorio((Date.now() ^ Math.imul(this.partida.dia.numero, 2654435761)) >>> 0),
      consumirPorcao: (id) => this.partida.consumirPorcao(id),
      receber: (valor) => this.partida.receber(valor),
    });
    this.resumoMostrado = false;
    this.figuraAjudante = this.criarFigura(0x5aa469, true);
    this.graficosDia = this.add.graphics().setDepth(PROFUNDIDADE_DIA);
    this.atualizarTudo();
  }

  private fecharDia(): void {
    const servico = this.servico;
    if (!servico) return;
    this.posicao = servico.celulaDe(servico.jogador);
    this.caminho = [];
    for (const { figura, balao } of this.figurasClientes.values()) {
      figura.destroy();
      balao.destroy();
    }
    this.figurasClientes.clear();
    this.figuraAjudante?.destroy();
    this.figuraAjudante = undefined;
    this.graficosDia?.destroy();
    this.graficosDia = undefined;
    this.servico = undefined;
    this.painelDia.mostrarResumo(undefined);
    this.atualizarBoneco();
    this.partida.concluirDia(); // avisa a partida: salva e atualiza a interface
  }

  private atualizarServico(deltaMs: number): void {
    const servico = this.servico;
    if (!servico) return;
    servico.avancar((Math.min(deltaMs, 250) / 1000) * this.velocidadeTempo);
    this.posicao = { ...servico.jogador.pos };
    this.atualizarBoneco();
    this.desenharDia(servico);
    if (servico.fase === 'encerrado' && !this.resumoMostrado) {
      this.resumoMostrado = true;
      this.mostrarResumo(servico);
      this.atualizarTudo();
    } else if (this.time.now - this.ultimaAtualizacaoUI > 200) {
      this.ultimaAtualizacaoUI = this.time.now;
      this.atualizarUIServico();
      this.publicar();
    }
  }

  private mostrarResumo(servico: Servico): void {
    const e = servico.estatisticas;
    const porcoes = this.partida.dia.menusEscolhidos.reduce((total, id) => total + this.partida.porcoes(id), 0);
    this.painelDia.mostrarResumo({
      numero: this.partida.dia.numero,
      chegaram: e.chegaram,
      atendidos: e.atendidos,
      perdidos: e.perdidos,
      receita: e.receita,
      porcoesRestantes: porcoes,
      dinheiro: this.partida.dinheiro,
    });
  }

  private dica(servico: Servico): string {
    if (servico.fase === 'encerrado') return 'O dia terminou.';
    if (servico.jogador.papel === 'cozinha') {
      return servico.fase === 'preparo'
        ? 'Você cuida da cozinha. Clique nas bancadas e no fogão para prepará-los. O ajudante cuida do salão.'
        : 'Você cuida da cozinha. Clique na bancada ou no fogão destacados para cozinhar os pedidos. O ajudante cuida do salão.';
    }
    return servico.fase === 'preparo'
      ? 'Você cuida do salão. O ajudante está preparando a cozinha: abra quando quiser.'
      : 'Você cuida do salão. Clique nos clientes que pedem (!), nas bandejas prontas e nos que querem pagar ($). O ajudante cuida da cozinha.';
  }

  private atualizarUIServico(): void {
    const servico = this.servico;
    if (!servico) {
      this.painelDia.atualizarServico({ visivel: false, fase: 'servico', tempo: '', atendidos: 0, perdidos: 0, receita: 0, pedidos: [], dica: '' });
      return;
    }
    const e = servico.estatisticas;
    this.painelDia.atualizarServico({
      visivel: true,
      fase: servico.fase,
      tempo: formatarTempo(servico.tempoRestante),
      atendidos: e.atendidos,
      perdidos: Object.values(e.perdidos).reduce((s, n) => s + n, 0),
      receita: e.receita,
      pedidos: servico.pedidos
        .filter((p) => p.estado === 'fila' || p.estado === 'pronto' || p.estado === 'retirado')
        .map((p) => ({
          id: p.id,
          menu: this.contexto.definicoesMenus.get(p.menuId)?.nome ?? p.menuId,
          estado: p.estado,
          etapas: p.etapas.map((et) => ({ nome: NOMES_ETAPA[et.tipo], estado: et.estado })),
        })),
      dica: this.dica(servico),
    });
  }

  private figuraDoCliente(cliente: Cliente): FiguraCliente {
    let figura = this.figurasClientes.get(cliente.id);
    if (!figura) {
      figura = {
        figura: this.criarFigura(CORES_CLIENTES[cliente.id % CORES_CLIENTES.length] ?? 0xa8a8b3, false),
        balao: this.add
          .text(0, 0, '', { fontFamily: FONTE, fontSize: '16px', fontStyle: 'bold', color: '#1b1b1f', backgroundColor: '#ffd166', padding: { x: 6, y: 2 } })
          .setOrigin(0.5)
          .setDepth(PROFUNDIDADE_FANTASMA - 1),
      };
      this.figurasClientes.set(cliente.id, figura);
    }
    return figura;
  }

  private desenharBandeja(g: Phaser.GameObjects.Graphics, x: number, y: number): void {
    g.fillStyle(0x000000, 0.35).fillEllipse(x, y + 3, 26, 10);
    g.fillStyle(0xf4f1ea, 1).fillEllipse(x, y, 24, 10);
    g.fillStyle(0xe8b04a, 1).fillCircle(x, y - 4, 6);
  }

  private desenharDia(servico: Servico): void {
    const g = this.graficosDia;
    if (!g) return;
    g.clear();

    const vivos = new Set<number>();
    for (const cliente of servico.clientes) {
      vivos.add(cliente.id);
      const { figura, balao } = this.figuraDoCliente(cliente);
      const p = gradeParaMundo(cliente.pos.coluna, cliente.pos.linha);
      figura.setPosition(p.x, p.y).setDepth(profundidade(cliente.pos.coluna, cliente.pos.linha) + 0.5);
      const simbolo = cliente.estado === 'esperando-pedido' ? '!' : cliente.estado === 'esperando-comida' ? '…' : cliente.estado === 'esperando-conta' ? '$' : '';
      const razao = cliente.esperaMax > 0 ? cliente.espera / cliente.esperaMax : 1;
      const fundo = cliente.estado === 'esperando-conta' && razao >= 0.25 ? '#62d26f' : razao < 0.25 ? '#e05252' : razao < 0.5 ? '#f4a259' : '#ffd166';
      balao.setVisible(simbolo !== '').setText(simbolo).setPosition(p.x, p.y - 84).setBackgroundColor(fundo).setColor(razao < 0.25 && fundo === '#e05252' ? '#ffffff' : '#1b1b1f');
    }
    for (const [id, { figura, balao }] of this.figurasClientes) {
      if (vivos.has(id)) continue;
      figura.destroy();
      balao.destroy();
      this.figurasClientes.delete(id);
    }

    const ajudante = servico.ajudante;
    const pa = gradeParaMundo(ajudante.pos.coluna, ajudante.pos.linha);
    this.figuraAjudante?.setPosition(pa.x, pa.y).setDepth(profundidade(ajudante.pos.coluna, ajudante.pos.linha));

    for (const ator of [servico.jogador, servico.ajudante]) {
      if (ator.carregando === undefined) continue;
      const p = gradeParaMundo(ator.pos.coluna, ator.pos.linha);
      this.desenharBandeja(g, p.x, p.y - 84);
    }

    for (const estacao of servico.estacoes) {
      const p = gradeParaMundo(estacao.celula.coluna, estacao.celula.linha);
      if (estacao.trabalho) {
        const feito = 1 - estacao.trabalho.restante / estacao.trabalho.total;
        g.fillStyle(0x000000, 0.55).fillRect(p.x - 22, p.y - 86, 44, 8);
        g.fillStyle(estacao.trabalho.tipo === 'preparar' ? 0x6fb3ff : 0xe8b04a, 1).fillRect(p.x - 20, p.y - 84, Math.max(0, Math.min(1, feito)) * 40, 4);
      }
      for (let i = 0; i < estacao.bandejas.length; i++) this.desenharBandeja(g, p.x - 12 + i * 10, p.y - 94 - i * 3);
      if (servico.fase === 'preparo' && !estacao.preparada && !estacao.trabalho) g.fillStyle(0xa8a8b3, 1).fillCircle(p.x, p.y - 88, 5);
    }

    // destaca onde o jogador pode clicar agora
    const pulso = 0.5 + 0.5 * Math.sin(this.time.now / 180);
    for (const acao of servico.acoesDisponiveis(servico.jogador.papel)) {
      this.desenharPoligono(g, losango(acao.celula.coluna, acao.celula.linha), 0xe8b04a, 0.12 + 0.2 * pulso, 3);
    }
  }

  // ---------- interface e realces ----------

  private atualizarTudo(): void {
    const selecionado = this.selecionadoId === undefined ? undefined : this.partida.sala.item(this.selecionadoId);
    this.painel.atualizar({
      modo: this.modo,
      dinheiro: this.partida.dinheiro,
      maoItemId: this.mao?.itemId,
      selecionado: selecionado ? { nome: this.definicoes.get(selecionado.itemId)?.nome ?? selecionado.itemId } : undefined,
      mensagem: this.mensagem,
      bloqueado: this.servico !== undefined,
    });
    this.painelDia.atualizarPlanejamento({
      visivel: this.modo === 'dia' && !this.servico,
      numero: this.partida.dia.numero,
      papel: this.partida.dia.papel,
      escolhidos: this.partida.dia.menusEscolhidos,
      estoque: this.partida.dia.estoque,
      dinheiro: this.partida.dinheiro,
      requisitos: verificarRequisitos(this.partida, ENTRADA.aparece),
      mensagem: this.mensagemDia,
    });
    this.atualizarUIServico();
    this.desenharRealces();
    this.publicar();
  }

  private publicar(): void {
    const servico = this.servico;
    const celula = this.celulaAtual();
    this.ultimaCelulaPublicada = `${celula.coluna},${celula.linha}`;
    const dia = this.partida.dia;
    publicarProgresso(document, {
      modo: this.modo,
      dinheiro: this.partida.dinheiro,
      itens: this.partida.sala.itens().length,
      personagem: celula,
      movendo: servico ? servico.jogador.caminho.length > 0 || servico.jogador.intencao !== undefined : this.caminho.length > 0,
      mao: this.mao?.itemId,
      selecionado: this.selecionadoId,
      dia: {
        numero: dia.numero,
        papel: dia.papel,
        menus: dia.menusEscolhidos.length,
        porcoes: dia.menusEscolhidos.reduce((total, id) => total + this.partida.porcoes(id), 0),
      },
      servico: servico
        ? {
            fase: servico.fase,
            atendidos: servico.estatisticas.atendidos,
            perdidos: Object.values(servico.estatisticas.perdidos).reduce((s, n) => s + n, 0),
            receita: servico.estatisticas.receita,
            acoes: servico.acoesDisponiveis(servico.jogador.papel).map((a): [number, number, string] => [a.celula.coluna, a.celula.linha, a.tipo]),
          }
        : undefined,
    });
  }

  private desenharPoligono(g: Phaser.GameObjects.Graphics, pontos: Ponto[], cor: number, alphaPreenchimento: number, espessura = 0): void {
    g.fillStyle(cor, alphaPreenchimento);
    g.beginPath();
    pontos.forEach((p, i) => (i === 0 ? g.moveTo(p.x, p.y) : g.lineTo(p.x, p.y)));
    g.closePath();
    if (alphaPreenchimento > 0) g.fillPath();
    if (espessura > 0) {
      g.lineStyle(espessura, cor, 0.95);
      g.strokePath();
    }
  }

  private desenharRealces(): void {
    const g = this.realces;
    if (!g) return;
    g.clear();
    this.fantasma?.setVisible(false);

    if (this.mao && this.modo === 'construir') {
      const hover = this.celulaHover;
      const tamanho = this.partida.sala.tamanho(this.mao.itemId, this.mao.rotacao);
      const definicao = this.definicoes.get(this.mao.itemId);
      if (hover && tamanho && definicao) {
        const celulas = this.partida.sala.celulasDe(this.mao.itemId, hover.coluna, hover.linha, this.mao.rotacao);
        const ocupadaPeloBoneco = celulas.some((c) => c.coluna === this.celulaAtual().coluna && c.linha === this.celulaAtual().linha);
        const motivo = this.partida.sala.motivoDeRecusa(this.mao.itemId, hover.coluna, hover.linha, this.mao.rotacao, this.mao.movendoId);
        const semDinheiro = this.mao.movendoId === undefined && this.partida.dinheiro < definicao.custo;
        const valido = motivo === null && !ocupadaPeloBoneco && !semDinheiro;
        this.desenharPoligono(g, losango(hover.coluna, hover.linha, tamanho.colunas, tamanho.linhas), valido ? 0x62d26f : 0xe05252, 0.4, 2);
        if (this.fantasma) {
          this.ancorar(this.fantasma, `${definicao.sprite}_${ANGULOS_ROTACAO[this.mao.rotacao]}`, hover.coluna + (tamanho.colunas - 1) / 2, hover.linha + (tamanho.linhas - 1) / 2);
          this.fantasma.setVisible(true).setTint(valido ? 0xffffff : 0xff8888);
        }
      }
    } else if (this.celulaHover) {
      this.desenharPoligono(g, losango(this.celulaHover.coluna, this.celulaHover.linha), 0xffffff, 0.12, 1);
    }

    const selecionado = this.selecionadoId === undefined ? undefined : this.partida.sala.item(this.selecionadoId);
    const tamanhoSel = selecionado ? this.partida.sala.tamanho(selecionado.itemId, selecionado.rotacao) : undefined;
    if (selecionado && tamanhoSel) {
      this.desenharPoligono(g, losango(selecionado.coluna, selecionado.linha, tamanhoSel.colunas, tamanhoSel.linhas), 0xe8b04a, 0.2, 3);
    }
  }

  // ---------- tela e movimento ----------

  private aplicarTela(): void {
    const enquadramento = calcularEnquadramento({ largura: this.scale.width, altura: this.scale.height });
    this.cameras.main.setZoom(enquadramento.zoom);
    this.cameras.main.centerOn(enquadramento.centroX, enquadramento.centroY);
  }

  override update(_tempo: number, delta: number): void {
    if (this.servico) {
      this.atualizarServico(delta);
      return;
    }
    if (this.caminho.length === 0) return;
    let restante = (VELOCIDADE_PERSONAGEM * delta) / 1000;
    while (restante > 0 && this.caminho.length > 0) {
      const alvo = this.caminho[0]!;
      const dc = alvo.coluna - this.posicao.coluna;
      const dl = alvo.linha - this.posicao.linha;
      const distancia = Math.hypot(dc, dl);
      if (distancia <= restante) {
        this.posicao = { coluna: alvo.coluna, linha: alvo.linha };
        restante -= distancia;
        this.caminho.shift();
      } else {
        this.posicao = { coluna: this.posicao.coluna + (dc / distancia) * restante, linha: this.posicao.linha + (dl / distancia) * restante };
        restante = 0;
      }
    }
    this.atualizarBoneco();
    const celula = this.celulaAtual();
    if (`${celula.coluna},${celula.linha}` !== this.ultimaCelulaPublicada || this.caminho.length === 0) this.publicar();
  }
}
