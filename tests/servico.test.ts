import { describe, expect, it } from 'vitest';
import { SERVICO } from '../src/config/jogo';
import { criarAleatorio } from '../src/jogo/aleatorio';
import type { Servico } from '../src/jogo/servico';
import type { Papel } from '../src/jogo/tipos';
import { novoServico, salaDeServico } from './ajudas';

/** Roda até o fim do dia (ou até o limite), chamando "aoPasso" a cada quarto de segundo simulado. */
function rodar(servico: Servico, aoPasso?: () => void, limite = 900): void {
  for (let t = 0; t < limite && servico.fase !== 'encerrado'; t += 0.25) {
    servico.avancar(0.25);
    aoPasso?.();
  }
}

/** Um jogador que só faz o que uma pessoa faria: clica na primeira ação disponível quando está parado. */
function jogadorQueSoClica(servico: Servico): void {
  const j = servico.jogador;
  if (j.caminho.length === 0 && !j.intencao) {
    const acao = servico.acoesDisponiveis(j.papel)[0];
    if (acao) servico.comandarJogador(acao.celula);
  }
}

function conferirDiaCompleto(servico: Servico, caixa: { valor: number }, preco: Map<string, number>): void {
  const e = servico.estatisticas;
  expect(servico.fase).toBe('encerrado');
  expect(servico.clientes).toHaveLength(0);
  expect(e.chegaram).toBeGreaterThan(10);
  expect(e.atendidos).toBeGreaterThan(0);
  const perdidos = Object.values(e.perdidos).reduce((s, n) => s + n, 0);
  expect(e.atendidos + perdidos).toBe(e.chegaram); // todo cliente ou foi atendido ou foi perdido
  expect(caixa.valor).toBe(e.receita);
  const esperada = Object.entries(e.vendidos).reduce((s, [id, n]) => s + n * (preco.get(id) ?? 0), 0);
  expect(e.receita).toBe(esperada);
  for (const pedido of servico.pedidos) expect(['entregue', 'cancelado']).toContain(pedido.estado);
  for (const estacao of servico.estacoes) {
    expect(estacao.trabalho).toBeUndefined();
  }
}

describe('dia de serviço completo', () => {
  for (const papel of ['salao', 'cozinha'] as Papel[]) {
    for (const semente of [1, 2, 3, 4]) {
      it(`função ${papel}, semente ${semente}: o dia fecha, o dinheiro bate e ninguém fica preso`, () => {
        const { servico, caixa, menus } = novoServico({ papel, semente, jogadorAutomatico: true });
        rodar(servico);
        conferirDiaCompleto(servico, caixa, new Map(menus.map((m) => [m.id, m.preco])));
      });
    }

    it(`função ${papel}: quem só clica nas ações disponíveis também completa o dia e atende gente`, () => {
      const { servico, caixa, menus } = novoServico({ papel, semente: 5 });
      rodar(servico, () => jogadorQueSoClica(servico));
      conferirDiaCompleto(servico, caixa, new Map(menus.map((m) => [m.id, m.preco])));
      expect(servico.estatisticas.atendidos).toBeGreaterThan(servico.estatisticas.chegaram / 2);
    });
  }

  it('dura entre 6 e 8 minutos contando o pré-preparo, com tudo funcionando', () => {
    const { servico } = novoServico({ papel: 'salao', jogadorAutomatico: true });
    let segundos = 0;
    while (servico.fase !== 'encerrado' && segundos < 900) {
      servico.avancar(0.5);
      segundos += 0.5;
    }
    expect(segundos).toBeGreaterThanOrEqual(SERVICO.duracaoServico);
    expect(segundos).toBeLessThanOrEqual(SERVICO.duracaoPreparo + SERVICO.duracaoServico + SERVICO.tempoExtra);
    expect(segundos / 60).toBeGreaterThanOrEqual(5);
    expect(segundos / 60).toBeLessThanOrEqual(8);
  });

  it('repete o mesmo dia com a mesma semente', () => {
    const resultado = () => {
      const { servico } = novoServico({ papel: 'cozinha', semente: 9, jogadorAutomatico: true });
      rodar(servico);
      return JSON.stringify(servico.estatisticas);
    };
    expect(resultado()).toBe(resultado());
  });

  it('nunca senta dois clientes na mesma cadeira', () => {
    const { servico } = novoServico({ papel: 'salao', semente: 6, jogadorAutomatico: true });
    rodar(servico, () => {
      const usados = servico.clientes.map((c) => c.assentoId);
      expect(new Set(usados).size).toBe(usados.length);
    });
  });
});

describe('regras do serviço', () => {
  it('sem cadeiras, todos os clientes se perdem por falta de lugar', () => {
    const { servico } = novoServico({ papel: 'salao', sala: salaDeServico({ semCadeiras: true }), jogadorAutomatico: true });
    rodar(servico);
    expect(servico.estatisticas.chegaram).toBeGreaterThan(0);
    expect(servico.estatisticas.perdidos['sem-lugar']).toBe(servico.estatisticas.chegaram);
    expect(servico.estatisticas.receita).toBe(0);
  });

  it('sem estoque, o cliente vai embora sem pagar', () => {
    const { servico } = novoServico({ papel: 'salao', estoqueInicial: 0, jogadorAutomatico: true });
    rodar(servico);
    expect(servico.estatisticas.perdidos['sem-estoque']).toBeGreaterThan(0);
    expect(servico.estatisticas.atendidos).toBe(0);
    expect(servico.estatisticas.receita).toBe(0);
  });

  it('com estoque limitado, atende até acabar e perde o resto', () => {
    const { servico, estoque } = novoServico({ papel: 'salao', estoqueInicial: 1, jogadorAutomatico: true, semente: 2 });
    rodar(servico);
    const vendidas = Object.values(servico.estatisticas.vendidos).reduce((s, n) => s + n, 0);
    expect(vendidas).toBeLessThanOrEqual(3); // 1 porção de cada um dos 3 menus
    expect(Object.values(estoque).every((n) => n === 0 || n === 1)).toBe(true);
    expect(servico.estatisticas.perdidos['sem-estoque']).toBeGreaterThan(0);
  });

  it('cozinha que ninguém opera: os pedidos não saem, os clientes perdem a paciência e vão embora', () => {
    const { servico } = novoServico({ papel: 'cozinha', semente: 3 }); // jogador parado; o ajudante só atende o salão
    rodar(servico);
    expect(servico.estatisticas.atendidos).toBe(0);
    expect(servico.estatisticas.perdidos.impaciencia).toBeGreaterThan(0);
    expect(servico.estatisticas.receita).toBe(0);
    expect(servico.pedidos.every((p) => p.estado === 'cancelado')).toBe(true);
  });

  it('salão que ninguém opera: ninguém faz o pedido, e ninguém é atendido', () => {
    const { servico } = novoServico({ papel: 'salao', semente: 3 });
    rodar(servico);
    expect(servico.estatisticas.atendidos).toBe(0);
    expect(servico.pedidos).toHaveLength(0);
    expect(servico.estatisticas.perdidos.impaciencia).toBeGreaterThan(0);
  });

  it('o ajudante prepara as estações no pré-preparo e o dia abre antes do fim dele', () => {
    const { servico } = novoServico({ papel: 'salao' });
    servico.avancar(SERVICO.duracaoPreparo - 10);
    expect(servico.fase).toBe('servico');
    expect(servico.estacoes.every((e) => e.preparada)).toBe(true);
  });

  it('uma estação sem preparo cozinha mais devagar', () => {
    const primeiroTrabalho = (abrirLogo: boolean) => {
      const { servico } = novoServico({ papel: 'salao', jogadorAutomatico: true });
      if (abrirLogo) servico.abrir();
      for (let i = 0; i < 4000; i++) {
        servico.avancar(0.05);
        const trabalho = servico.estacoes.map((e) => e.trabalho).find((t) => t?.tipo === 'etapa');
        if (trabalho) return trabalho.total;
      }
      return undefined;
    };
    expect(primeiroTrabalho(false)).toBe(SERVICO.duracaoEtapa.entrada);
    expect(primeiroTrabalho(true)).toBe(SERVICO.duracaoEtapa.entrada * SERVICO.multiplicadorSemPreparo);
  });

  it('abrir() antes do fim do pré-preparo começa o serviço na hora', () => {
    const { servico } = novoServico({ papel: 'cozinha' });
    expect(servico.fase).toBe('preparo');
    servico.abrir();
    expect(servico.fase).toBe('servico');
  });
});

describe('o que cada função pode fazer', () => {
  it('a cozinha só prepara e cozinha; o salão só pede, busca, entrega e cobra', () => {
    const { servico } = novoServico({ papel: 'salao', semente: 4, jogadorAutomatico: true });
    const cozinha = new Set<string>();
    const salao = new Set<string>();
    rodar(servico, () => {
      for (const a of servico.acoesDisponiveis('cozinha')) cozinha.add(a.tipo);
      for (const a of servico.acoesDisponiveis('salao')) salao.add(a.tipo);
    });
    expect([...cozinha].sort()).toEqual(['cozinhar', 'preparar']);
    expect([...salao].sort()).toEqual(['buscar', 'cobrar', 'entregar', 'pedido']);
  });

  it('não há ações depois que o dia fecha', () => {
    const { servico } = novoServico({ papel: 'salao', jogadorAutomatico: true });
    rodar(servico);
    expect(servico.acoesDisponiveis('salao')).toEqual([]);
    expect(servico.acoesDisponiveis('cozinha')).toEqual([]);
    expect(servico.comandarJogador({ coluna: 1, linha: 1 })).toBe(false);
  });

  it('clicar numa célula sem ação só leva o jogador até lá', () => {
    const { servico } = novoServico({ papel: 'cozinha' });
    expect(servico.comandarJogador({ coluna: 7, linha: 1 })).toBe(true);
    expect(servico.jogador.intencao).toEqual({ tipo: 'ir' });
    servico.avancar(5);
    expect(servico.celulaDe(servico.jogador)).toEqual({ coluna: 7, linha: 1 });
  });

  it('clicar numa célula inalcançável é recusado', () => {
    const { servico } = novoServico({ papel: 'cozinha' });
    expect(servico.comandarJogador({ coluna: 50, linha: 50 })).toBe(false);
  });

  it('a cozinha prepara uma estação clicando nela durante o pré-preparo', () => {
    const { servico } = novoServico({ papel: 'cozinha' });
    const alvo = servico.estacoes[0]!;
    expect(servico.acoesDisponiveis('cozinha').map((a) => a.tipo)).toEqual(['preparar', 'preparar']);
    servico.comandarJogador(alvo.celula);
    servico.avancar(8);
    expect(alvo.preparada).toBe(true);
  });
});

describe('sorteio com semente', () => {
  it('fica entre 0 e 1 e se repete com a mesma semente', () => {
    const a = criarAleatorio(42);
    const b = criarAleatorio(42);
    for (let i = 0; i < 1000; i++) {
      const x = a();
      expect(x).toBe(b());
      expect(x >= 0 && x < 1).toBe(true);
    }
  });
});
