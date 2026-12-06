import Phaser from 'phaser';
import { publicarProgresso } from '../app/estado';
import type { Contexto } from '../app/iniciar';
import { ARTE, ESCALA_SPRITE, SALA, VELOCIDADE_PERSONAGEM } from '../config/jogo';
import { buscarCaminho, celulaLivreMaisProxima } from '../core/caminho';
import { celulaNoPonto, gradeParaMundo, losango, profundidade, type Celula, type Ponto } from '../core/isometrica';
import { calcularEnquadramento } from '../core/tela';
import type { Partida, Recusa } from '../jogo/partida';
import { ANGULOS_ROTACAO, proximaRotacao, type DefinicaoItem, type ItemColocado, type Rotacao } from '../jogo/sala';
import { Painel, type Modo } from '../ui/painel';

/** Distância do centro da base de um objeto até o fundo do sprite, em fração da largura (geometria da arte do Kenney). */
const ANCORA_K = ARTE.celulaAltura / 2 / ARTE.celulaLargura;
const PASTA_ARTE = 'assets/kenney/furniture/';
const ANGULO_PAREDE_ESQUERDA = 'SE';
const ANGULO_PAREDE_DIREITA = 'SW';
const PROFUNDIDADE_PISO = -1000;
const PROFUNDIDADE_PAREDE = -500;
const PROFUNDIDADE_REALCE = 900;
const PROFUNDIDADE_FANTASMA = 1000;
/** Escurece o piso de madeira do pack para os móveis, que têm a mesma cor, se destacarem. */
const COR_PISO = 0xa38a6c;

const TEXTO_RECUSA: Record<Recusa, string> = {
  fora: 'Fora da sala.',
  ocupado: 'Esse espaço está ocupado.',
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

/**
 * Salão do restaurante: piso e paredes fixos, itens que o jogador compra, move, gira
 * e remove, e um personagem que anda sozinho até a célula clicada.
 */
export class CenaSalao extends Phaser.Scene {
  private contexto!: Contexto;
  private partida!: Partida;
  private painel!: Painel;
  private definicoes = new Map<string, DefinicaoItem>();

  private modo: Modo = 'jogar';
  private mao?: Mao;
  private selecionadoId?: number;
  private mensagem?: string;
  private celulaHover?: Celula;

  private spritesItens = new Map<number, { sprite: Phaser.GameObjects.Image; chave: string }>();
  private fantasma?: Phaser.GameObjects.Image;
  private realces?: Phaser.GameObjects.Graphics;
  private boneco?: Phaser.GameObjects.Container;

  private posicao: Celula = { coluna: 0, linha: 0 }; // fracionária durante o movimento
  private caminho: Celula[] = [];
  private ultimaCelulaPublicada = '';

  constructor() {
    super('CenaSalao');
  }

  init(): void {
    this.contexto = this.registry.get('contexto') as Contexto;
    this.partida = this.contexto.partida;
    this.definicoes = new Map(
      this.contexto.dados.itens.map((i) => [
        i.id,
        { id: i.id, nome: i.nome, categoriaId: i.categoriaId, sprite: i.sprite, colunas: i.colunas, linhas: i.linhas, custo: i.custo },
      ]),
    );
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
    teclado?.on('keydown-B', () => this.escolherModo(this.modo === 'jogar' ? 'construir' : 'jogar'));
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

  private criarBoneco(): void {
    const g = this.add.graphics();
    g.fillStyle(0x000000, 0.25).fillEllipse(0, 0, 34, 14); // sombra
    g.fillStyle(0x4a6fa5, 1).fillRoundedRect(-14, -48, 28, 40, 8); // corpo
    g.fillStyle(0xf1c9a0, 1).fillCircle(0, -58, 11); // cabeça
    g.fillStyle(0xffffff, 1).fillRoundedRect(-9, -76, 18, 12, 4); // chapéu de cozinheiro
    this.boneco = this.add.container(0, 0, [g]);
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
  }

  // ---------- entrada ----------

  private celulaDoPonteiro(p: Phaser.Input.Pointer): Celula | undefined {
    const mundo = this.cameras.main.getWorldPoint(p.x, p.y);
    const celula = celulaNoPonto(mundo.x, mundo.y);
    const dentro = celula.coluna >= 0 && celula.linha >= 0 && celula.coluna < SALA.colunas && celula.linha < SALA.linhas;
    return dentro ? celula : undefined;
  }

  private celulaAtual(): Celula {
    return { coluna: Math.round(this.posicao.coluna), linha: Math.round(this.posicao.linha) };
  }

  private clicar(celula: Celula | undefined): void {
    this.mensagem = undefined;
    if (this.modo === 'jogar') {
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
    if (modo === this.modo) return;
    this.modo = modo;
    this.mao = undefined;
    this.selecionadoId = undefined;
    this.mensagem = undefined;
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

  // ---------- interface e realces ----------

  private atualizarTudo(): void {
    const selecionado = this.selecionadoId === undefined ? undefined : this.partida.sala.item(this.selecionadoId);
    this.painel.atualizar({
      modo: this.modo,
      dinheiro: this.partida.dinheiro,
      maoItemId: this.mao?.itemId,
      selecionado: selecionado ? { nome: this.definicoes.get(selecionado.itemId)?.nome ?? selecionado.itemId } : undefined,
      mensagem: this.mensagem,
    });
    this.desenharRealces();
    this.publicar();
  }

  private publicar(): void {
    const celula = this.celulaAtual();
    this.ultimaCelulaPublicada = `${celula.coluna},${celula.linha}`;
    publicarProgresso(document, {
      modo: this.modo,
      dinheiro: this.partida.dinheiro,
      itens: this.partida.sala.itens().length,
      personagem: celula,
      movendo: this.caminho.length > 0,
      mao: this.mao?.itemId,
      selecionado: this.selecionadoId,
    });
  }

  private desenharPoligono(pontos: Ponto[], cor: number, alphaPreenchimento: number, espessura = 0): void {
    const g = this.realces;
    if (!g) return;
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
    this.realces?.clear();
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
        this.desenharPoligono(losango(hover.coluna, hover.linha, tamanho.colunas, tamanho.linhas), valido ? 0x62d26f : 0xe05252, 0.4, 2);
        if (this.fantasma) {
          this.ancorar(this.fantasma, `${definicao.sprite}_${ANGULOS_ROTACAO[this.mao.rotacao]}`, hover.coluna + (tamanho.colunas - 1) / 2, hover.linha + (tamanho.linhas - 1) / 2);
          this.fantasma.setVisible(true).setTint(valido ? 0xffffff : 0xff8888);
        }
      }
    } else if (this.celulaHover) {
      this.desenharPoligono(losango(this.celulaHover.coluna, this.celulaHover.linha), 0xffffff, 0.12, 1);
    }

    const selecionado = this.selecionadoId === undefined ? undefined : this.partida.sala.item(this.selecionadoId);
    const tamanhoSel = selecionado ? this.partida.sala.tamanho(selecionado.itemId, selecionado.rotacao) : undefined;
    if (selecionado && tamanhoSel) {
      this.desenharPoligono(losango(selecionado.coluna, selecionado.linha, tamanhoSel.colunas, tamanhoSel.linhas), 0xe8b04a, 0.2, 3);
    }
  }

  // ---------- tela e movimento ----------

  private aplicarTela(): void {
    const enquadramento = calcularEnquadramento({ largura: this.scale.width, altura: this.scale.height });
    this.cameras.main.setZoom(enquadramento.zoom);
    this.cameras.main.centerOn(enquadramento.centroX, enquadramento.centroY);
  }

  override update(_tempo: number, delta: number): void {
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
