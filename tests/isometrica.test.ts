import { describe, expect, it } from 'vitest';
import { ALTURA_PAREDE, CELULA, SALA, TELA_BASE } from '../src/config/jogo';
import { celulaNoPonto, gradeParaMundo, losango, mundoParaGrade, profundidade } from '../src/core/isometrica';

describe('grade isométrica', () => {
  it('converte da grade para o mundo e de volta', () => {
    for (const [coluna, linha] of [[0, 0], [3, 5], [9, 7], [-0.5, 2.5], [4.25, 1.75]] as const) {
      const { x, y } = gradeParaMundo(coluna, linha);
      const volta = mundoParaGrade(x, y);
      expect(volta.coluna).toBeCloseTo(coluna, 9);
      expect(volta.linha).toBeCloseTo(linha, 9);
    }
  });

  it('a coluna avança para baixo e à direita; a linha, para baixo e à esquerda', () => {
    const origem = gradeParaMundo(0, 0);
    const coluna = gradeParaMundo(1, 0);
    const linha = gradeParaMundo(0, 1);
    expect(coluna.x - origem.x).toBeCloseTo(CELULA.largura / 2, 9);
    expect(coluna.y - origem.y).toBeCloseTo(CELULA.altura / 2, 9);
    expect(linha.x - origem.x).toBeCloseTo(-CELULA.largura / 2, 9);
    expect(linha.y - origem.y).toBeCloseTo(CELULA.altura / 2, 9);
  });

  it('acha a célula certa no centro e perto das bordas do losango', () => {
    for (let linha = 0; linha < SALA.linhas; linha++) {
      for (let coluna = 0; coluna < SALA.colunas; coluna++) {
        const centro = gradeParaMundo(coluna, linha);
        expect(celulaNoPonto(centro.x, centro.y)).toEqual({ coluna, linha });
        const perto = gradeParaMundo(coluna + 0.4, linha - 0.4);
        expect(celulaNoPonto(perto.x, perto.y)).toEqual({ coluna, linha });
      }
    }
  });

  it('desenha o losango de uma célula com a largura e a altura da célula', () => {
    const [topo, direita, base, esquerda] = losango(2, 2);
    expect(direita!.x - esquerda!.x).toBeCloseTo(CELULA.largura, 9);
    expect(base!.y - topo!.y).toBeCloseTo(CELULA.altura, 9);
  });

  it('um bloco 2×1 tem o dobro de comprimento ao longo da coluna', () => {
    const [topo, direita] = losango(0, 0, 2, 1);
    expect(direita!.x - topo!.x).toBeCloseTo(CELULA.largura, 9); // 2 células a meia largura cada
  });

  it('a sala inteira, com as paredes, cabe na área segura e fica centralizada', () => {
    const esquerda = gradeParaMundo(-0.5, SALA.linhas - 0.5).x;
    const direita = gradeParaMundo(SALA.colunas - 0.5, -0.5).x;
    const topoPiso = gradeParaMundo(-0.5, -0.5).y;
    const fundo = gradeParaMundo(SALA.colunas - 0.5, SALA.linhas - 0.5).y;
    expect((esquerda + direita) / 2).toBeCloseTo(TELA_BASE.largura / 2, 6);
    expect(esquerda).toBeGreaterThanOrEqual(0);
    expect(direita).toBeLessThanOrEqual(TELA_BASE.largura);
    expect(topoPiso - ALTURA_PAREDE).toBeGreaterThanOrEqual(0);
    expect(fundo).toBeLessThanOrEqual(TELA_BASE.altura);
  });

  it('desenha na frente o que está mais perto da câmera', () => {
    expect(profundidade(3, 3)).toBeGreaterThan(profundidade(2, 3));
    expect(profundidade(3, 3)).toBeGreaterThan(profundidade(3, 2));
    // uma mesa 2×1 em (2,2) tem a quina da frente em (3,2): a célula (4,2) está na frente dela
    expect(profundidade(4, 2)).toBeGreaterThan(profundidade(2, 2, 2, 1));
    expect(profundidade(1, 2)).toBeLessThan(profundidade(2, 2, 2, 1));
  });
});
