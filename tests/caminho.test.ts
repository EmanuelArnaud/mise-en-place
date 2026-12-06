import { describe, expect, it } from 'vitest';
import { buscarCaminho, celulaLivreMaisProxima, type Grade } from '../src/core/caminho';

/** Monta uma grade de um desenho: "#" é obstáculo e "." é chão. */
function gradeDe(mapa: string[]): Grade {
  return { colunas: mapa[0]!.length, linhas: mapa.length, bloqueada: (c, l) => mapa[l]![c] === '#' };
}

const vizinhas = (a: { coluna: number; linha: number }, b: { coluna: number; linha: number }) =>
  Math.max(Math.abs(a.coluna - b.coluna), Math.abs(a.linha - b.linha)) === 1;

describe('buscarCaminho', () => {
  it('anda em linha reta', () => {
    const caminho = buscarCaminho(gradeDe(['.....']), { coluna: 0, linha: 0 }, { coluna: 4, linha: 0 });
    expect(caminho).toHaveLength(5);
    expect(caminho![0]).toEqual({ coluna: 0, linha: 0 });
    expect(caminho![4]).toEqual({ coluna: 4, linha: 0 });
  });

  it('usa a diagonal quando é mais curto', () => {
    const caminho = buscarCaminho(gradeDe(['...', '...', '...']), { coluna: 0, linha: 0 }, { coluna: 2, linha: 2 });
    expect(caminho).toHaveLength(3);
  });

  it('já está no destino: caminho de uma célula', () => {
    expect(buscarCaminho(gradeDe(['..']), { coluna: 1, linha: 0 }, { coluna: 1, linha: 0 })).toEqual([{ coluna: 1, linha: 0 }]);
  });

  it('contorna obstáculos sem passar por eles nem cortar quinas', () => {
    const grade = gradeDe(['.#.', '.#.', '...']);
    const caminho = buscarCaminho(grade, { coluna: 0, linha: 0 }, { coluna: 2, linha: 0 })!;
    expect(caminho).toHaveLength(7);
    for (let i = 0; i < caminho.length; i++) {
      expect(grade.bloqueada(caminho[i]!.coluna, caminho[i]!.linha)).toBe(false);
      if (i > 0) expect(vizinhas(caminho[i - 1]!, caminho[i]!)).toBe(true);
    }
  });

  it('não corta a quina entre dois obstáculos', () => {
    expect(buscarCaminho(gradeDe(['.#', '#.']), { coluna: 0, linha: 0 }, { coluna: 1, linha: 1 })).toBeNull();
  });

  it('devolve null quando o destino está isolado', () => {
    expect(buscarCaminho(gradeDe(['.#.', '.#.']), { coluna: 0, linha: 0 }, { coluna: 2, linha: 1 })).toBeNull();
  });

  it('devolve null para destino fora da grade ou ocupado no modo exato', () => {
    const grade = gradeDe(['..#']);
    expect(buscarCaminho(grade, { coluna: 0, linha: 0 }, { coluna: 5, linha: 0 })).toBeNull();
    expect(buscarCaminho(grade, { coluna: 0, linha: 0 }, { coluna: 2, linha: 0 })).toBeNull();
  });

  it('no modo adjacente, vai até a célula livre ao lado do obstáculo clicado', () => {
    const grade = gradeDe(['...', '..#']);
    const destino = { coluna: 2, linha: 1 };
    const caminho = buscarCaminho(grade, { coluna: 0, linha: 0 }, destino, { ate: 'adjacente' })!;
    const fim = caminho[caminho.length - 1]!;
    expect(grade.bloqueada(fim.coluna, fim.linha)).toBe(false);
    expect(Math.abs(fim.coluna - destino.coluna) + Math.abs(fim.linha - destino.linha)).toBe(1);
  });

  it('no modo adjacente, um destino livre continua sendo o destino', () => {
    const caminho = buscarCaminho(gradeDe(['...']), { coluna: 0, linha: 0 }, { coluna: 2, linha: 0 }, { ate: 'adjacente' })!;
    expect(caminho[caminho.length - 1]).toEqual({ coluna: 2, linha: 0 });
  });
});

describe('celulaLivreMaisProxima', () => {
  it('devolve a própria célula se estiver livre', () => {
    expect(celulaLivreMaisProxima(gradeDe(['...']), { coluna: 1, linha: 0 })).toEqual({ coluna: 1, linha: 0 });
  });

  it('procura a vizinha livre quando a preferida está ocupada', () => {
    const achada = celulaLivreMaisProxima(gradeDe(['.#.']), { coluna: 1, linha: 0 })!;
    expect(Math.abs(achada.coluna - 1)).toBe(1);
  });

  it('devolve null se a grade estiver cheia', () => {
    expect(celulaLivreMaisProxima(gradeDe(['##', '##']), { coluna: 0, linha: 0 })).toBeNull();
  });
});
