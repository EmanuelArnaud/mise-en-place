import { ENTRADA, SERVICO, VELOCIDADE_PERSONAGEM } from '../config/jogo';
import { buscarCaminho, type Grade } from '../core/caminho';
import type { Celula } from '../core/isometrica';
import { sortearEntre, type Aleatorio } from './aleatorio';
import { acharEstacoes, assentosAlcancaveis, type TipoEstacao } from './layout';
import type { Sala } from './sala';
import type { DefinicaoMenu, Papel } from './tipos';

export type FaseServico = 'preparo' | 'servico' | 'encerrado';
export type TipoEtapa = 'entrada' | 'prato' | 'sobremesa';
export type EstadoCliente = 'entrando' | 'esperando-pedido' | 'esperando-comida' | 'comendo' | 'esperando-conta' | 'saindo';
export type MotivoPerda = 'sem-lugar' | 'sem-estoque' | 'impaciencia' | 'encerramento';
export type TipoAcao = 'preparar' | 'cozinhar' | 'pedido' | 'buscar' | 'entregar' | 'cobrar';

export interface Posicao {
  coluna: number;
  linha: number;
}

/** Algo que anda pela sala: o jogador, o ajudante ou um cliente. */
export interface Corpo {
  pos: Posicao;
  caminho: Celula[];
  /** Células por segundo. */
  velocidade: number;
}

export interface Etapa {
  tipo: TipoEtapa;
  estacao: TipoEstacao;
  duracao: number;
  estado: 'pendente' | 'cozinhando' | 'pronta';
}

export interface Pedido {
  id: number;
  clienteId: number;
  menuId: string;
  etapas: Etapa[];
  /** fila: sendo preparado; pronto: bandeja esperando; retirado: com o garçom; entregue; cancelado. */
  estado: 'fila' | 'pronto' | 'retirado' | 'entregue' | 'cancelado';
}

export interface Cliente extends Corpo {
  id: number;
  menuId: string;
  estado: EstadoCliente;
  assentoId: number;
  celulaAssento: Celula;
  celulaAproximacao: Celula;
  /** Segundos de paciência que restam no estado atual. */
  espera: number;
  esperaMax: number;
  comer: number;
  pedidoId?: number;
  removido: boolean;
}

export interface Estacao {
  itemId: number;
  tipo: TipoEstacao;
  celula: Celula;
  preparada: boolean;
  trabalho?: { tipo: 'preparar' | 'etapa'; restante: number; total: number; pedidoId?: number; etapa?: number };
  /** Pedidos prontos esperando o garçom nesta estação. */
  bandejas: number[];
}

export type Intencao = { tipo: 'estacao'; itemId: number } | { tipo: 'cliente'; clienteId: number } | { tipo: 'ir' };

export interface Ator extends Corpo {
  id: 'jogador' | 'ajudante';
  papel: Papel;
  intencao?: Intencao;
  /** Id do pedido cuja bandeja está nas mãos. */
  carregando?: number;
  automatico: boolean;
  /** Segundos até a próxima tentativa de decisão automática. */
  espera: number;
}

/** Algo que o jogador pode fazer agora, e a célula onde clicar para fazê-lo. */
export interface Acao {
  tipo: TipoAcao;
  celula: Celula;
  alvo: Intencao;
}

export interface EstatisticasServico {
  chegaram: number;
  atendidos: number;
  receita: number;
  perdidos: Record<MotivoPerda, number>;
  vendidos: Record<string, number>;
}

export interface OpcoesServico {
  sala: Sala;
  /** Os menus escolhidos para o dia. */
  menus: readonly DefinicaoMenu[];
  /** Função do jogador; a outra fica com o ajudante automático. */
  papel: Papel;
  jogadorInicial: Celula;
  aleatorio: Aleatorio;
  /** Usa uma porção do estoque; false se acabou. */
  consumirPorcao(menuId: string): boolean;
  /** Entra dinheiro de uma venda. */
  receber(valor: number): void;
  /** O jogador também é conduzido pela decisão automática (usado nos testes). */
  jogadorAutomatico?: boolean;
  entrada?: Celula;
}

const PASSO_MAXIMO = 0.05;
const PRIORIDADE: Record<TipoAcao, number> = { entregar: 0, preparar: 0, cozinhar: 0, buscar: 1, cobrar: 2, pedido: 3 };

const mesmaCelula = (a: Celula, b: Celula) => a.coluna === b.coluna && a.linha === b.linha;
const adjacente = (a: Celula, b: Celula) => Math.abs(a.coluna - b.coluna) + Math.abs(a.linha - b.linha) === 1;

/**
 * Simulação de um dia de serviço: pré-preparo, serviço e encerramento. O jogador cuida da
 * cozinha ou do salão; a outra função é feita por um ajudante automático, que não erra.
 * Não depende do Phaser: a cena só desenha o que esta classe calcula.
 */
export class Servico {
  fase: FaseServico = 'preparo';
  readonly jogador: Ator;
  readonly ajudante: Ator;
  readonly clientes: Cliente[] = [];
  readonly pedidos: Pedido[] = [];
  readonly estacoes: Estacao[];
  readonly estatisticas: EstatisticasServico = {
    chegaram: 0,
    atendidos: 0,
    receita: 0,
    perdidos: { 'sem-lugar': 0, 'sem-estoque': 0, impaciencia: 0, encerramento: 0 },
    vendidos: {},
  };

  private readonly entrada: Celula;
  private readonly grade: Grade;
  private readonly menusPorId: ReadonlyMap<string, DefinicaoMenu>;
  private readonly assentosOcupados = new Set<number>();
  private tempoPreparo = 0;
  private tempoServico = 0;
  private proximaChegada = 0;
  private proximoClienteId = 1;
  private proximoPedidoId = 1;

  constructor(private readonly opcoes: OpcoesServico) {
    this.entrada = opcoes.entrada ?? { ...ENTRADA.aparece };
    this.grade = opcoes.sala.grade();
    this.menusPorId = new Map(opcoes.menus.map((m) => [m.id, m]));
    this.estacoes = acharEstacoes(opcoes.sala).map((e) => ({ ...e, preparada: false, bandejas: [] }));
    const outro: Papel = opcoes.papel === 'cozinha' ? 'salao' : 'cozinha';
    this.jogador = this.criarAtor('jogador', opcoes.papel, opcoes.jogadorInicial, opcoes.jogadorAutomatico ?? false);
    this.ajudante = this.criarAtor('ajudante', outro, this.entrada, true);
  }

  private criarAtor(id: Ator['id'], papel: Papel, inicio: Celula, automatico: boolean): Ator {
    return { id, papel, pos: { ...inicio }, caminho: [], velocidade: VELOCIDADE_PERSONAGEM, automatico, espera: 0 };
  }

  // ---------- tempo ----------

  /** Segundos que faltam na fase atual (0 depois do fim das chegadas). */
  get tempoRestante(): number {
    if (this.fase === 'preparo') return Math.max(0, SERVICO.duracaoPreparo - this.tempoPreparo);
    if (this.fase === 'servico') return Math.max(0, SERVICO.duracaoServico - this.tempoServico);
    return 0;
  }

  /** Termina o pré-preparo e abre o restaurante. */
  abrir(): void {
    if (this.fase === 'preparo') this.iniciarServico();
  }

  private iniciarServico(): void {
    this.fase = 'servico';
    this.tempoServico = 0;
    this.proximaChegada = 2;
  }

  /** Avança a simulação em passos curtos, para que ela se comporte igual em qualquer velocidade. */
  avancar(segundos: number): void {
    let restante = segundos;
    while (restante > 1e-9 && this.fase !== 'encerrado') {
      const h = Math.min(PASSO_MAXIMO, restante);
      this.passo(h);
      restante -= h;
    }
  }

  private passo(h: number): void {
    if (this.fase === 'preparo') {
      this.tempoPreparo += h;
      if (this.tempoPreparo >= SERVICO.duracaoPreparo || this.estacoes.every((e) => e.preparada)) this.iniciarServico();
    } else {
      this.tempoServico += h;
      this.chegadas(h);
    }
    this.atualizarEstacoes(h);
    this.atualizarAtores(h);
    this.atualizarClientes(h);
    if (this.fase === 'servico') this.verificarFim();
  }

  private verificarFim(): void {
    if (this.tempoServico >= SERVICO.duracaoServico && this.clientes.length === 0) {
      this.encerrar();
    } else if (this.tempoServico >= SERVICO.duracaoServico + SERVICO.tempoExtra) {
      for (const cliente of [...this.clientes]) if (cliente.estado !== 'saindo') this.perder(cliente, 'encerramento');
      this.clientes.length = 0;
      this.encerrar();
    }
  }

  private encerrar(): void {
    this.fase = 'encerrado';
    for (const estacao of this.estacoes) estacao.trabalho = undefined;
    for (const ator of [this.jogador, this.ajudante]) {
      ator.caminho = [];
      ator.intencao = undefined;
    }
  }

  // ---------- movimento ----------

  celulaDe(corpo: Corpo): Celula {
    return { coluna: Math.round(corpo.pos.coluna) + 0, linha: Math.round(corpo.pos.linha) + 0 };
  }

  private mover(corpo: Corpo, h: number): void {
    let restante = corpo.velocidade * h;
    while (restante > 0 && corpo.caminho.length > 0) {
      const alvo = corpo.caminho[0]!;
      const dc = alvo.coluna - corpo.pos.coluna;
      const dl = alvo.linha - corpo.pos.linha;
      const distancia = Math.hypot(dc, dl);
      if (distancia <= restante) {
        corpo.pos = { coluna: alvo.coluna, linha: alvo.linha };
        restante -= distancia;
        corpo.caminho.shift();
      } else {
        corpo.pos = { coluna: corpo.pos.coluna + (dc / distancia) * restante, linha: corpo.pos.linha + (dl / distancia) * restante };
        restante = 0;
      }
    }
  }

  /** Manda o ator andar até uma célula livre ao lado do alvo (ou até o alvo, se livre). */
  private ordenar(ator: Ator, alvo: Celula, intencao: Intencao): boolean {
    const caminho = buscarCaminho(this.grade, this.celulaDe(ator), alvo, { ate: 'adjacente' });
    if (!caminho) return false;
    ator.caminho = caminho.slice(1);
    ator.intencao = intencao;
    return true;
  }

  // ---------- o que o jogador pode fazer ----------

  private atorDoPapel(papel: Papel): Ator {
    return this.jogador.papel === papel ? this.jogador : this.ajudante;
  }

  /** A próxima etapa de um pedido que uma estação deste tipo pode preparar, do pedido mais antigo. */
  private proximaEtapa(tipo: TipoEstacao): { pedido: Pedido; indice: number } | undefined {
    for (const pedido of this.pedidos) {
      if (pedido.estado !== 'fila') continue;
      const indice = pedido.etapas.findIndex((e) => e.estado !== 'pronta');
      const etapa = pedido.etapas[indice];
      if (etapa && etapa.estado === 'pendente' && etapa.estacao === tipo) return { pedido, indice };
    }
    return undefined;
  }

  /** As ações possíveis para quem faz a função dada. A cena usa isto para destacar as células certas. */
  acoesDisponiveis(papel: Papel): Acao[] {
    const acoes: Acao[] = [];
    if (this.fase === 'encerrado') return acoes;
    if (papel === 'cozinha') {
      for (const e of this.estacoes) {
        const alvo: Intencao = { tipo: 'estacao', itemId: e.itemId };
        if (this.fase === 'preparo' && !e.preparada && !e.trabalho) acoes.push({ tipo: 'preparar', celula: e.celula, alvo });
        if (this.fase === 'servico' && !e.trabalho && this.proximaEtapa(e.tipo)) acoes.push({ tipo: 'cozinhar', celula: e.celula, alvo });
      }
    } else if (this.fase === 'servico') {
      const carregando = this.atorDoPapel('salao').carregando;
      for (const c of this.clientes) {
        const alvo: Intencao = { tipo: 'cliente', clienteId: c.id };
        if (c.estado === 'esperando-pedido') acoes.push({ tipo: 'pedido', celula: c.celulaAssento, alvo });
        else if (c.estado === 'esperando-comida' && carregando !== undefined && c.pedidoId === carregando) acoes.push({ tipo: 'entregar', celula: c.celulaAssento, alvo });
        else if (c.estado === 'esperando-conta') acoes.push({ tipo: 'cobrar', celula: c.celulaAssento, alvo });
      }
      if (carregando === undefined) {
        for (const e of this.estacoes) {
          if (e.bandejas.length > 0) acoes.push({ tipo: 'buscar', celula: e.celula, alvo: { tipo: 'estacao', itemId: e.itemId } });
        }
      }
    }
    return acoes;
  }

  /**
   * Clique do jogador numa célula: faz a ação que houver ali para a sua função
   * (depois de andar até lá); senão, só anda até a célula ou até o lado dela.
   */
  comandarJogador(celula: Celula): boolean {
    if (this.fase === 'encerrado') return false;
    const acao = this.acoesDisponiveis(this.jogador.papel).find((a) => mesmaCelula(a.celula, celula));
    return acao ? this.ordenar(this.jogador, acao.celula, acao.alvo) : this.ordenar(this.jogador, celula, { tipo: 'ir' });
  }

  // ---------- atores ----------

  private atualizarAtores(h: number): void {
    for (const ator of [this.jogador, this.ajudante]) {
      if (ator.espera > 0) ator.espera -= h;
      if (ator.automatico && ator.caminho.length === 0 && !ator.intencao && ator.espera <= 0) this.decidir(ator);
      this.mover(ator, h);
      if (ator.caminho.length === 0 && ator.intencao) {
        this.executar(ator);
        ator.intencao = undefined;
      }
    }
  }

  /** Decisão automática: o que fazer primeiro, e o mais perto. Não erra e não se atrasa. */
  private decidir(ator: Ator): void {
    const origem = this.celulaDe(ator);
    const distancia = (a: Acao) => Math.abs(a.celula.coluna - origem.coluna) + Math.abs(a.celula.linha - origem.linha);
    const acoes = this.acoesDisponiveis(ator.papel).sort((a, b) => PRIORIDADE[a.tipo] - PRIORIDADE[b.tipo] || distancia(a) - distancia(b));
    for (const acao of acoes) if (this.ordenar(ator, acao.celula, acao.alvo)) return;
    ator.espera = 0.4;
  }

  private executar(ator: Ator): void {
    const intencao = ator.intencao;
    if (!intencao || intencao.tipo === 'ir' || this.fase === 'encerrado') return;
    const aqui = this.celulaDe(ator);
    if (intencao.tipo === 'estacao') {
      const estacao = this.estacoes.find((e) => e.itemId === intencao.itemId);
      if (!estacao || !adjacente(aqui, estacao.celula)) return;
      if (ator.papel === 'cozinha') {
        if (this.fase === 'preparo') {
          if (!estacao.preparada && !estacao.trabalho) {
            estacao.trabalho = { tipo: 'preparar', restante: SERVICO.duracaoPreparoEstacao, total: SERVICO.duracaoPreparoEstacao };
          }
        } else {
          this.iniciarEtapa(estacao);
        }
      } else if (this.fase === 'servico' && ator.carregando === undefined) {
        const id = estacao.bandejas.shift();
        const pedido = this.pedidos.find((p) => p.id === id);
        if (pedido && pedido.estado === 'pronto') {
          pedido.estado = 'retirado';
          ator.carregando = pedido.id;
        }
      }
      return;
    }
    const cliente = this.clientes.find((c) => c.id === intencao.clienteId && !c.removido);
    if (!cliente || ator.papel !== 'salao' || this.fase !== 'servico' || !adjacente(aqui, cliente.celulaAssento)) return;
    if (cliente.estado === 'esperando-pedido') this.tomarPedido(cliente);
    else if (cliente.estado === 'esperando-comida' && ator.carregando !== undefined && cliente.pedidoId === ator.carregando) this.entregar(ator, cliente);
    else if (cliente.estado === 'esperando-conta') this.cobrar(cliente);
  }

  // ---------- cozinha ----------

  private iniciarEtapa(estacao: Estacao): void {
    if (estacao.trabalho) return;
    const proxima = this.proximaEtapa(estacao.tipo);
    if (!proxima) return;
    const etapa = proxima.pedido.etapas[proxima.indice]!;
    etapa.estado = 'cozinhando';
    const total = etapa.duracao * (estacao.preparada ? 1 : SERVICO.multiplicadorSemPreparo);
    estacao.trabalho = { tipo: 'etapa', restante: total, total, pedidoId: proxima.pedido.id, etapa: proxima.indice };
  }

  private atualizarEstacoes(h: number): void {
    for (const estacao of this.estacoes) {
      const trabalho = estacao.trabalho;
      if (!trabalho) continue;
      trabalho.restante -= h;
      if (trabalho.restante > 0) continue;
      estacao.trabalho = undefined;
      if (trabalho.tipo === 'preparar') {
        estacao.preparada = true;
        continue;
      }
      const pedido = this.pedidos.find((p) => p.id === trabalho.pedidoId);
      const etapa = pedido?.etapas[trabalho.etapa ?? -1];
      if (!pedido || !etapa || pedido.estado !== 'fila') continue;
      etapa.estado = 'pronta';
      if (pedido.etapas.every((e) => e.estado === 'pronta')) {
        pedido.estado = 'pronto';
        estacao.bandejas.push(pedido.id);
      }
    }
  }

  private cancelarPedido(id: number): void {
    const pedido = this.pedidos.find((p) => p.id === id);
    if (!pedido) return;
    pedido.estado = 'cancelado';
    for (const estacao of this.estacoes) {
      if (estacao.trabalho?.pedidoId === id) estacao.trabalho = undefined;
      estacao.bandejas = estacao.bandejas.filter((b) => b !== id);
    }
    for (const ator of [this.jogador, this.ajudante]) if (ator.carregando === id) ator.carregando = undefined;
  }

  // ---------- clientes ----------

  private chegadas(h: number): void {
    if (this.tempoServico >= SERVICO.duracaoServico) return;
    this.proximaChegada -= h;
    if (this.proximaChegada > 0) return;
    this.chegar();
    this.proximaChegada = sortearEntre(this.opcoes.aleatorio, SERVICO.intervaloChegada.min, SERVICO.intervaloChegada.max);
  }

  private chegar(): void {
    this.estatisticas.chegaram += 1;
    const menu = this.opcoes.menus[Math.floor(this.opcoes.aleatorio() * this.opcoes.menus.length)];
    const livres = assentosAlcancaveis(this.opcoes.sala, this.entrada).filter((a) => !this.assentosOcupados.has(a.itemId));
    const assento = livres[Math.floor(this.opcoes.aleatorio() * livres.length)];
    const caminho = assento ? buscarCaminho(this.grade, this.entrada, assento.celula, { ate: 'adjacente' }) : null;
    if (!menu || !assento || !caminho) {
      this.estatisticas.perdidos['sem-lugar'] += 1;
      return;
    }
    this.assentosOcupados.add(assento.itemId);
    this.clientes.push({
      id: this.proximoClienteId++,
      menuId: menu.id,
      estado: 'entrando',
      assentoId: assento.itemId,
      celulaAssento: assento.celula,
      celulaAproximacao: caminho[caminho.length - 1]!,
      pos: { ...this.entrada },
      caminho: caminho.slice(1),
      velocidade: SERVICO.velocidadeCliente,
      espera: 0,
      esperaMax: 0,
      comer: 0,
      removido: false,
    });
  }

  private esperar(cliente: Cliente, estado: EstadoCliente, segundos: number): void {
    cliente.estado = estado;
    cliente.espera = segundos;
    cliente.esperaMax = segundos;
  }

  private atualizarClientes(h: number): void {
    for (const cliente of [...this.clientes]) {
      if (cliente.estado === 'entrando') {
        this.mover(cliente, h);
        if (cliente.caminho.length === 0) {
          cliente.pos = { ...cliente.celulaAssento }; // senta na cadeira
          this.esperar(cliente, 'esperando-pedido', SERVICO.paciencia.pedido);
        }
      } else if (cliente.estado === 'saindo') {
        this.mover(cliente, h);
        if (cliente.caminho.length === 0) cliente.removido = true;
      } else if (cliente.estado === 'comendo') {
        cliente.comer -= h;
        if (cliente.comer <= 0) this.esperar(cliente, 'esperando-conta', SERVICO.paciencia.conta);
      } else {
        cliente.espera -= h;
        if (cliente.espera <= 0) this.perder(cliente, 'impaciencia');
      }
    }
    for (let i = this.clientes.length - 1; i >= 0; i--) if (this.clientes[i]!.removido) this.clientes.splice(i, 1);
  }

  private tomarPedido(cliente: Cliente): void {
    if (!this.opcoes.consumirPorcao(cliente.menuId)) {
      this.perder(cliente, 'sem-estoque');
      return;
    }
    const etapas = (tipo: TipoEtapa, estacao: TipoEstacao): Etapa => ({ tipo, estacao, duracao: SERVICO.duracaoEtapa[tipo], estado: 'pendente' });
    const pedido: Pedido = {
      id: this.proximoPedidoId++,
      clienteId: cliente.id,
      menuId: cliente.menuId,
      etapas: [etapas('entrada', 'preparo'), etapas('prato', 'fogao'), etapas('sobremesa', 'preparo')],
      estado: 'fila',
    };
    this.pedidos.push(pedido);
    cliente.pedidoId = pedido.id;
    this.esperar(cliente, 'esperando-comida', SERVICO.paciencia.comida);
  }

  private entregar(ator: Ator, cliente: Cliente): void {
    const pedido = this.pedidos.find((p) => p.id === cliente.pedidoId);
    if (pedido) pedido.estado = 'entregue';
    ator.carregando = undefined;
    cliente.estado = 'comendo';
    cliente.comer = SERVICO.tempoComer;
  }

  private cobrar(cliente: Cliente): void {
    const preco = this.menusPorId.get(cliente.menuId)?.preco ?? 0;
    this.estatisticas.atendidos += 1;
    this.estatisticas.receita += preco;
    this.estatisticas.vendidos[cliente.menuId] = (this.estatisticas.vendidos[cliente.menuId] ?? 0) + 1;
    this.opcoes.receber(preco);
    this.sair(cliente);
  }

  private perder(cliente: Cliente, motivo: MotivoPerda): void {
    this.estatisticas.perdidos[motivo] += 1;
    if (cliente.pedidoId !== undefined) this.cancelarPedido(cliente.pedidoId);
    this.sair(cliente);
  }

  /** O cliente levanta e vai até a porta. */
  private sair(cliente: Cliente): void {
    this.assentosOcupados.delete(cliente.assentoId);
    cliente.estado = 'saindo';
    cliente.espera = 0;
    cliente.pos = { ...cliente.celulaAproximacao };
    const caminho = buscarCaminho(this.grade, cliente.celulaAproximacao, this.entrada);
    cliente.caminho = caminho ? caminho.slice(1) : [];
    if (cliente.caminho.length === 0) cliente.removido = true;
  }
}
