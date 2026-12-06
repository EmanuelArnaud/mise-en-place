import { describe, expect, it } from 'vitest';
import { podeComecar, verificarRequisitos } from '../src/jogo/planejamento';
import { Partida } from '../src/jogo/partida';
import { definicoesDeTeste, ENTRADA_TESTE, estadoDeTeste, menusDeTeste } from './ajudas';

const entrada = ENTRADA_TESTE[1]!;
const nova = () => new Partida(definicoesDeTeste(), menusDeTeste(), estadoDeTeste(5000), 10, 8, ENTRADA_TESTE);
const faltando = (p: Partida) => verificarRequisitos(p, entrada).filter((r) => !r.ok).map((r) => r.id);

function mobiliar(partida: Partida): void {
  partida.comprarEColocar('bancada', 2, 0, 0);
  partida.comprarEColocar('fogao', 3, 0, 0);
  partida.comprarEColocar('mesa', 5, 4, 0);
  partida.comprarEColocar('cadeira', 5, 3, 0);
}

describe('verificarRequisitos', () => {
  it('numa sala vazia, falta tudo', () => {
    expect(faltando(nova())).toEqual(['fogao', 'preparo', 'assento', 'menus', 'estoque']);
  });

  it('cobra cada requisito até o dia poder começar', () => {
    const partida = nova();
    mobiliar(partida);
    expect(faltando(partida)).toEqual(['menus', 'estoque']);
    for (const id of ['m1', 'm2', 'm3']) partida.alternarMenu(id);
    expect(faltando(partida)).toEqual(['estoque']);
    partida.comprarPorcoes('m1', 5);
    const requisitos = verificarRequisitos(partida, entrada);
    expect(podeComecar(requisitos)).toBe(true);
    expect(faltando(partida)).toEqual([]);
  });

  it('uma cadeira longe de qualquer mesa não conta como lugar', () => {
    const partida = nova();
    partida.comprarEColocar('cadeira', 7, 6, 0);
    expect(faltando(partida)).toContain('assento');
  });

  it('um fogão cercado de móveis, que ninguém alcança, não conta', () => {
    const partida = nova();
    partida.comprarEColocar('fogao', 9, 7, 0);
    partida.comprarEColocar('bancada', 8, 7, 0);
    partida.comprarEColocar('bancada', 9, 6, 0);
    partida.comprarEColocar('cadeira', 8, 6, 0);
    expect(faltando(partida)).toContain('fogao');
  });

  it('mostra quantos menus faltam', () => {
    const partida = nova();
    partida.alternarMenu('m1');
    expect(verificarRequisitos(partida, entrada).find((r) => r.id === 'menus')?.texto).toBe('3 menus escolhidos (1/3)');
  });
});
