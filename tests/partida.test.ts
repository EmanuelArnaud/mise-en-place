import { describe, expect, it } from 'vitest';
import { Partida, type EstadoPartida } from '../src/jogo/partida';
import { definicoesDeTeste, estadoDeTeste, menusDeTeste } from './ajudas';

const estadoInicial = (dinheiro = 500): EstadoPartida => estadoDeTeste(dinheiro);
const novaPartida = (dinheiro = 500) => new Partida(definicoesDeTeste(), menusDeTeste(), estadoInicial(dinheiro), 6, 4);

describe('Partida: comprar e colocar', () => {
  it('desconta o custo e coloca o item', () => {
    const partida = novaPartida();
    const r = partida.comprarEColocar('mesa', 1, 1, 0);
    expect(r.ok).toBe(true);
    expect(partida.dinheiro).toBe(400);
    expect(partida.sala.itens()).toHaveLength(1);
  });

  it('numera os itens em sequência', () => {
    const partida = novaPartida();
    const a = partida.comprarEColocar('cadeira', 0, 0, 0);
    const b = partida.comprarEColocar('cadeira', 1, 0, 0);
    expect(a.ok && a.item.id).toBe(1);
    expect(b.ok && b.item.id).toBe(2);
  });

  it('recusa sem dinheiro suficiente, sem gastar nada', () => {
    const partida = novaPartida(30);
    expect(partida.comprarEColocar('cadeira', 0, 0, 0)).toEqual({ ok: false, motivo: 'sem-dinheiro' });
    expect(partida.dinheiro).toBe(30);
    expect(partida.sala.itens()).toHaveLength(0);
  });

  it('recusa lugar ocupado e fora da sala, sem gastar nada', () => {
    const partida = novaPartida();
    partida.comprarEColocar('mesa', 1, 1, 0);
    expect(partida.comprarEColocar('cadeira', 2, 1, 0)).toEqual({ ok: false, motivo: 'ocupado' });
    expect(partida.comprarEColocar('cadeira', 9, 9, 0)).toEqual({ ok: false, motivo: 'fora' });
    expect(partida.dinheiro).toBe(400);
  });

  it('recusa construir onde o personagem está', () => {
    const partida = novaPartida();
    expect(partida.comprarEColocar('mesa', 1, 1, 0, [{ coluna: 2, linha: 1 }])).toEqual({ ok: false, motivo: 'proibido' });
    expect(partida.dinheiro).toBe(500);
  });

  it('recusa item desconhecido', () => {
    expect(novaPartida().comprarEColocar('fantasma', 0, 0, 0)).toEqual({ ok: false, motivo: 'desconhecido' });
  });
});

describe('Partida: mover, girar e remover', () => {
  it('move sem custo e libera o lugar antigo', () => {
    const partida = novaPartida();
    partida.comprarEColocar('mesa', 1, 1, 0);
    const r = partida.mover(1, 3, 2, 0);
    expect(r.ok).toBe(true);
    expect(partida.dinheiro).toBe(400);
    expect(partida.sala.ocupante(1, 1)).toBeUndefined();
    expect(partida.sala.ocupante(3, 2)?.id).toBe(1);
  });

  it('permite mover para uma posição que se sobrepõe ao próprio lugar antigo', () => {
    const partida = novaPartida();
    partida.comprarEColocar('mesa', 1, 1, 0);
    expect(partida.mover(1, 2, 1, 0).ok).toBe(true);
  });

  it('recusa mover para lugar ocupado e mantém o item onde estava', () => {
    const partida = novaPartida();
    partida.comprarEColocar('mesa', 0, 0, 0);
    partida.comprarEColocar('cadeira', 3, 0, 0);
    expect(partida.mover(1, 2, 0, 0)).toEqual({ ok: false, motivo: 'ocupado' });
    expect(partida.sala.item(1)?.coluna).toBe(0);
  });

  it('gira a mesa 2×1 para 1×2 no mesmo canto', () => {
    const partida = novaPartida();
    partida.comprarEColocar('mesa', 1, 1, 0);
    expect(partida.girar(1).ok).toBe(true);
    expect(partida.sala.item(1)?.rotacao).toBe(1);
    expect(partida.sala.ocupante(1, 2)?.id).toBe(1);
    expect(partida.sala.ocupante(2, 1)).toBeUndefined();
  });

  it('não gira se o novo espaço estiver ocupado', () => {
    const partida = novaPartida();
    partida.comprarEColocar('mesa', 1, 1, 0);
    partida.comprarEColocar('cadeira', 1, 2, 0);
    expect(partida.girar(1)).toEqual({ ok: false, motivo: 'ocupado' });
    expect(partida.sala.item(1)?.rotacao).toBe(0);
  });

  it('remove e devolve o custo', () => {
    const partida = novaPartida();
    partida.comprarEColocar('mesa', 1, 1, 0);
    expect(partida.remover(1).ok).toBe(true);
    expect(partida.dinheiro).toBe(500);
    expect(partida.sala.itens()).toHaveLength(0);
    expect(partida.remover(1)).toEqual({ ok: false, motivo: 'inexistente' });
  });
});

describe('Partida: estado e avisos', () => {
  it('restaura exatamente o estado salvo', () => {
    const partida = novaPartida();
    partida.comprarEColocar('mesa', 1, 1, 0);
    partida.comprarEColocar('cadeira', 0, 3, 0);
    partida.remover(2);
    const estado = partida.paraEstado();
    const restaurada = new Partida(definicoesDeTeste(), menusDeTeste(), estado, 6, 4);
    expect(restaurada.paraEstado()).toEqual(estado);
    expect(restaurada.descartados).toEqual([]);
    // o próximo id continua depois do maior usado
    const nova = restaurada.comprarEColocar('cadeira', 5, 3, 0);
    expect(nova.ok && nova.item.id).toBe(3);
  });

  it('descarta do save o que não pode ser restaurado, sem quebrar', () => {
    const estado: EstadoPartida = {
      dia: estadoDeTeste().dia,
      dinheiro: 100,
      sala: {
        proximoId: 4,
        itens: [
          { id: 1, itemId: 'mesa', coluna: 1, linha: 1, rotacao: 0 },
          { id: 2, itemId: 'item-removido-dos-dados', coluna: 0, linha: 0, rotacao: 0 },
          { id: 3, itemId: 'cadeira', coluna: 2, linha: 1, rotacao: 0 }, // sobrepõe a mesa
        ],
      },
    };
    const partida = new Partida(definicoesDeTeste(), menusDeTeste(), estado, 6, 4);
    expect(partida.sala.itens().map((i) => i.id)).toEqual([1]);
    expect(partida.descartados.map((i) => i.id)).toEqual([2, 3]);
    expect(partida.dinheiro).toBe(100 + 40); // a cadeira descartada é reembolsada; o item desconhecido não tem custo
  });

  it('avisa a cada mudança e para de avisar depois de cancelar', () => {
    const partida = novaPartida();
    let avisos = 0;
    const cancelar = partida.aoMudar(() => avisos++);
    partida.comprarEColocar('mesa', 1, 1, 0);
    partida.mover(1, 3, 2, 0);
    partida.remover(1);
    expect(avisos).toBe(3);
    cancelar();
    partida.comprarEColocar('cadeira', 0, 0, 0);
    expect(avisos).toBe(3);
  });

  it('não avisa quando a ação é recusada', () => {
    const partida = novaPartida(10);
    let avisos = 0;
    partida.aoMudar(() => avisos++);
    partida.comprarEColocar('mesa', 1, 1, 0);
    expect(avisos).toBe(0);
  });
});

describe('Partida: entrada reservada', () => {
  const reservadas = [{ coluna: 0, linha: 1 }];

  it('recusa construir na entrada, sem gastar nada', () => {
    const partida = new Partida(definicoesDeTeste(), menusDeTeste(), estadoDeTeste(), 6, 4, reservadas);
    expect(partida.comprarEColocar('cadeira', 0, 1, 0)).toEqual({ ok: false, motivo: 'reservado' });
    expect(partida.comprarEColocar('mesa', 0, 0, 1)).toEqual({ ok: false, motivo: 'reservado' }); // girada, ocupa (0,0) e (0,1)
    expect(partida.dinheiro).toBe(500);
  });

  it('descarta do save, com reembolso, um item que ficaria na entrada', () => {
    const estado = estadoDeTeste(100);
    estado.sala = { proximoId: 2, itens: [{ id: 1, itemId: 'cadeira', coluna: 0, linha: 1, rotacao: 0 }] };
    const partida = new Partida(definicoesDeTeste(), menusDeTeste(), estado, 6, 4, reservadas);
    expect(partida.sala.itens()).toHaveLength(0);
    expect(partida.dinheiro).toBe(140);
  });
});

describe('Partida: planejamento do dia', () => {
  it('escolhe e tira menus, com limite de 3', () => {
    const partida = novaPartida();
    for (const id of ['m1', 'm2', 'm3']) expect(partida.alternarMenu(id)).toEqual({ ok: true });
    expect(partida.alternarMenu('m4')).toEqual({ ok: false, motivo: 'limite-de-menus' });
    expect(partida.alternarMenu('m2')).toEqual({ ok: true });
    expect(partida.dia.menusEscolhidos).toEqual(['m1', 'm3']);
    expect(partida.alternarMenu('m4')).toEqual({ ok: true });
    expect(partida.alternarMenu('fantasma')).toEqual({ ok: false, motivo: 'menu-inexistente' });
  });

  it('compra porções só de menus escolhidos e só com dinheiro', () => {
    const partida = novaPartida(300);
    expect(partida.comprarPorcoes('m1', 5)).toEqual({ ok: false, motivo: 'menu-nao-escolhido' });
    partida.alternarMenu('m1');
    expect(partida.comprarPorcoes('m1', 5)).toEqual({ ok: true });
    expect(partida.dinheiro).toBe(300 - 5 * 24);
    expect(partida.porcoes('m1')).toBe(5);
    expect(partida.comprarPorcoes('m1', 100)).toEqual({ ok: false, motivo: 'sem-dinheiro' });
    expect(partida.porcoes('m1')).toBe(5);
  });

  it('consome porções até acabar e guarda o estoque entre dias', () => {
    const partida = novaPartida();
    partida.alternarMenu('m1');
    partida.comprarPorcoes('m1', 2);
    expect(partida.consumirPorcao('m1')).toBe(true);
    expect(partida.consumirPorcao('m1')).toBe(true);
    expect(partida.consumirPorcao('m1')).toBe(false);
    partida.comprarPorcoes('m1', 3);
    partida.concluirDia();
    expect(partida.dia.numero).toBe(2);
    expect(partida.porcoes('m1')).toBe(3);
  });

  it('recebe dinheiro, troca a função e restaura o planejamento do estado salvo', () => {
    const partida = novaPartida(100);
    partida.alternarMenu('m1');
    partida.comprarPorcoes('m1', 1);
    partida.receber(60);
    partida.definirPapel('cozinha');
    expect(partida.dinheiro).toBe(100 - 24 + 60);
    const restaurada = new Partida(definicoesDeTeste(), menusDeTeste(), partida.paraEstado(), 6, 4);
    expect(restaurada.paraEstado()).toEqual(partida.paraEstado());
    expect(restaurada.dia.papel).toBe('cozinha');
  });

  it('ignora menus e estoque que não existem mais nos dados', () => {
    const estado = estadoDeTeste();
    estado.dia = { numero: 4, papel: 'salao', menusEscolhidos: ['m1', 'sumiu'], estoque: { m1: 3, sumiu: 9 } };
    const partida = new Partida(definicoesDeTeste(), menusDeTeste(), estado, 6, 4);
    expect(partida.dia.menusEscolhidos).toEqual(['m1']);
    expect(partida.dia.estoque).toEqual({ m1: 3 });
  });
});
