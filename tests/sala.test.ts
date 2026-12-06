import { describe, expect, it } from 'vitest';
import { proximaRotacao, Sala, type ItemColocado } from '../src/jogo/sala';
import { definicoesDeTeste } from './ajudas';

const novaSala = () => new Sala(6, 4, definicoesDeTeste());
const mesa = (id: number, coluna: number, linha: number, rotacao: ItemColocado['rotacao'] = 0): ItemColocado => ({ id, itemId: 'mesa', coluna, linha, rotacao });

describe('Sala', () => {
  it('troca colunas e linhas nas rotações ímpares', () => {
    const sala = novaSala();
    expect(sala.tamanho('mesa', 0)).toEqual({ colunas: 2, linhas: 1 });
    expect(sala.tamanho('mesa', 1)).toEqual({ colunas: 1, linhas: 2 });
    expect(sala.tamanho('mesa', 2)).toEqual({ colunas: 2, linhas: 1 });
    expect(sala.tamanho('mesa', 3)).toEqual({ colunas: 1, linhas: 2 });
    expect(sala.tamanho('fantasma', 0)).toBeUndefined();
  });

  it('gira em quatro passos e volta ao começo', () => {
    expect(proximaRotacao(0)).toBe(1);
    expect(proximaRotacao(3)).toBe(0);
  });

  it('ocupa todas as células do item', () => {
    const sala = novaSala();
    sala.adicionar(mesa(1, 1, 1));
    expect(sala.ocupante(1, 1)?.id).toBe(1);
    expect(sala.ocupante(2, 1)?.id).toBe(1);
    expect(sala.ocupante(3, 1)).toBeUndefined();
    expect(sala.grade().bloqueada(2, 1)).toBe(true);
    expect(sala.grade().bloqueada(2, 2)).toBe(false);
  });

  it('recusa item fora da sala, sobreposto ou desconhecido', () => {
    const sala = novaSala();
    sala.adicionar(mesa(1, 1, 1));
    expect(sala.motivoDeRecusa('mesa', -1, 0, 0)).toBe('fora');
    expect(sala.motivoDeRecusa('mesa', 5, 0, 0)).toBe('fora'); // a segunda célula sairia da sala
    expect(sala.motivoDeRecusa('mesa', 0, 3, 1)).toBe('fora'); // girada, passa da última linha
    expect(sala.motivoDeRecusa('cadeira', 2, 1, 0)).toBe('ocupado');
    expect(sala.motivoDeRecusa('fantasma', 0, 0, 0)).toBe('desconhecido');
    expect(sala.motivoDeRecusa('cadeira', 0, 0, 0)).toBeNull();
  });

  it('libera o espaço do próprio item ao movê-lo', () => {
    const sala = novaSala();
    sala.adicionar(mesa(1, 1, 1));
    expect(sala.motivoDeRecusa('mesa', 2, 1, 0)).toBe('ocupado');
    expect(sala.motivoDeRecusa('mesa', 2, 1, 0, 1)).toBeNull();
  });

  it('falha ao adicionar com conflito ou id repetido', () => {
    const sala = novaSala();
    sala.adicionar(mesa(1, 1, 1));
    expect(() => sala.adicionar(mesa(2, 2, 1))).toThrow('ocupado');
    expect(() => sala.adicionar(mesa(1, 4, 3))).toThrow('id repetido');
  });

  it('libera as células ao remover', () => {
    const sala = novaSala();
    sala.adicionar(mesa(1, 1, 1));
    expect(sala.remover(1)?.id).toBe(1);
    expect(sala.ocupante(1, 1)).toBeUndefined();
    expect(sala.itens()).toEqual([]);
    expect(sala.remover(1)).toBeUndefined();
  });

  it('trata células proibidas como bloqueadas na grade de caminhos', () => {
    const grade = novaSala().grade([{ coluna: 3, linha: 2 }]);
    expect(grade.bloqueada(3, 2)).toBe(true);
    expect(grade.bloqueada(2, 2)).toBe(false);
  });
});

describe('Sala: células reservadas', () => {
  it('recusa construir nelas, mas deixa o chão livre para andar', () => {
    const sala = new Sala(6, 4, definicoesDeTeste(), [{ coluna: 0, linha: 2 }]);
    expect(sala.motivoDeRecusa('cadeira', 0, 2, 0)).toBe('reservado');
    expect(sala.motivoDeRecusa('mesa', 0, 2, 0)).toBe('reservado'); // 2×1 que cobre a célula
    expect(sala.motivoDeRecusa('cadeira', 1, 2, 0)).toBeNull();
    expect(sala.ehReservada(0, 2)).toBe(true);
    expect(sala.grade().bloqueada(0, 2)).toBe(false);
  });
});
