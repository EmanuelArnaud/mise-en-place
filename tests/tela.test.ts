import { describe, expect, it } from 'vitest';
import { TELA_BASE } from '../src/config/jogo';
import { calcularEnquadramento, calcularTamanhoDoCanvas, DENSIDADE_MAXIMA } from '../src/core/tela';

describe('calcularEnquadramento', () => {
  it('não escala uma janela do tamanho da base', () => {
    const e = calcularEnquadramento({ largura: 1280, altura: 720 });
    expect(e.zoom).toBe(1);
    expect(e.mundoVisivel).toEqual({ largura: 1280, altura: 720 });
  });

  it('escala uma janela 16:9 maior sem mostrar nada além da área segura', () => {
    const e = calcularEnquadramento({ largura: 1920, altura: 1080 });
    expect(e.zoom).toBe(1.5);
    expect(e.mundoVisivel).toEqual({ largura: 1280, altura: 720 });
  });

  it('estende o cenário nas laterais em telas mais compridas (20:9)', () => {
    const e = calcularEnquadramento({ largura: 2400, altura: 1080 });
    expect(e.zoom).toBe(1.5);
    expect(e.mundoVisivel).toEqual({ largura: 1600, altura: 720 });
  });

  it('estende o cenário em cima e embaixo em telas mais altas (16:10)', () => {
    const e = calcularEnquadramento({ largura: 1280, altura: 800 });
    expect(e.zoom).toBe(1);
    expect(e.mundoVisivel).toEqual({ largura: 1280, altura: 800 });
  });

  it('sempre mostra a área segura inteira', () => {
    const janelas = [
      [320, 568], [390, 844], [844, 390], [1024, 768], [1280, 720], [1366, 768],
      [1440, 900], [1920, 1080], [2560, 1080], [3440, 1440],
    ] as const;
    for (const [largura, altura] of janelas) {
      const e = calcularEnquadramento({ largura, altura });
      expect(e.mundoVisivel.largura + 1e-6).toBeGreaterThanOrEqual(TELA_BASE.largura);
      expect(e.mundoVisivel.altura + 1e-6).toBeGreaterThanOrEqual(TELA_BASE.altura);
    }
  });

  it('centraliza a câmera no centro da área segura', () => {
    const e = calcularEnquadramento({ largura: 1000, altura: 1000 });
    expect(e.centroX).toBe(640);
    expect(e.centroY).toBe(360);
    expect(e.areaSegura).toEqual({ x: 0, y: 0, largura: 1280, altura: 720 });
  });

  it('rejeita janelas sem tamanho', () => {
    expect(() => calcularEnquadramento({ largura: 0, altura: 720 })).toThrow(RangeError);
    expect(() => calcularEnquadramento({ largura: 1280, altura: Number.NaN })).toThrow(RangeError);
  });
});

describe('calcularTamanhoDoCanvas', () => {
  it('numa tela comum (densidade 1), o canvas tem o tamanho da janela', () => {
    expect(calcularTamanhoDoCanvas({ largura: 1280, altura: 720 }, 1)).toEqual({ largura: 1280, altura: 720, zoom: 1, densidade: 1 });
  });

  it('numa tela retina (densidade 2), o canvas tem o dobro de pixels e o zoom o devolve ao tamanho da janela', () => {
    const t = calcularTamanhoDoCanvas({ largura: 1000, altura: 600 }, 2);
    expect(t).toEqual({ largura: 2000, altura: 1200, zoom: 0.5, densidade: 2 });
    expect(t.largura * t.zoom).toBe(1000);
    expect(t.altura * t.zoom).toBe(600);
  });

  it(`limita a densidade a ${DENSIDADE_MAXIMA}×, para não pesar em celulares de densidade 3`, () => {
    const t = calcularTamanhoDoCanvas({ largura: 390, altura: 844 }, 3);
    expect(t.densidade).toBe(DENSIDADE_MAXIMA);
    expect(t.largura).toBe(780);
  });

  it('aceita densidade fracionária e arredonda os pixels', () => {
    const t = calcularTamanhoDoCanvas({ largura: 1001, altura: 601 }, 1.5);
    expect(t.densidade).toBe(1.5);
    expect(t.largura).toBe(1502); // 1501,5 arredondado
    expect(t.altura).toBe(902); // 901,5 arredondado
  });

  it('ignora densidades inválidas ou menores que 1', () => {
    for (const ruim of [0, -2, 0.5, Number.NaN, Number.POSITIVE_INFINITY]) {
      expect(calcularTamanhoDoCanvas({ largura: 800, altura: 600 }, ruim).densidade).toBe(1);
    }
  });

  it('rejeita janela sem tamanho', () => {
    expect(() => calcularTamanhoDoCanvas({ largura: 0, altura: 600 }, 2)).toThrow(RangeError);
  });
});
