import { describe, expect, it } from 'vitest';
import { TELA_BASE } from '../src/config/jogo';
import { calcularEnquadramento } from '../src/core/tela';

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
