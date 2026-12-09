import { TELA_BASE } from '../config/jogo';

export interface Dimensoes {
  largura: number;
  altura: number;
}

export interface EnquadramentoTela {
  /** Fator de escala do mundo na janela (o menor entre largura e altura). */
  zoom: number;
  /** Ponto do mundo que fica no centro da janela. */
  centroX: number;
  centroY: number;
  /** Parte do mundo visível na janela; é sempre igual ou maior que a área segura. */
  mundoVisivel: Dimensoes;
  /** Retângulo 16:9 em coordenadas do mundo onde fica tudo que é jogável. */
  areaSegura: { x: number; y: number; largura: number; altura: number };
}

/**
 * Calcula como encaixar a área segura 16:9 numa janela de qualquer proporção.
 * A área segura sempre aparece inteira; o cenário se estende além dela nas
 * laterais (telas mais compridas) ou em cima e embaixo (telas mais altas).
 */
export function calcularEnquadramento(
  janela: Dimensoes,
  base: Dimensoes = TELA_BASE,
): EnquadramentoTela {
  if (!(janela.largura > 0) || !(janela.altura > 0)) {
    throw new RangeError(`Janela sem tamanho: ${janela.largura}×${janela.altura}`);
  }
  const zoom = Math.min(janela.largura / base.largura, janela.altura / base.altura);
  return {
    zoom,
    centroX: base.largura / 2,
    centroY: base.altura / 2,
    mundoVisivel: { largura: janela.largura / zoom, altura: janela.altura / zoom },
    areaSegura: { x: 0, y: 0, largura: base.largura, altura: base.altura },
  };
}

/** Densidade de pixels máxima usada no canvas. Acima disso o ganho de nitidez não compensa o custo de desenho. */
export const DENSIDADE_MAXIMA = 2;

export interface TamanhoDoCanvas {
  /** Largura e altura do canvas em pixels reais, que é onde o jogo desenha. */
  largura: number;
  altura: number;
  /** Multiplicador do tamanho de exibição: 1/densidade faz o canvas ocupar exatamente a janela. */
  zoom: number;
  /** Densidade efetivamente usada, entre 1 e o máximo. */
  densidade: number;
}

/**
 * Tamanho do canvas para uma janela em pixels CSS e a densidade de pixels da tela. Em telas
 * retina e celulares o canvas ganha pixels reais; sem isso o navegador estica uma imagem de
 * baixa resolução e tudo fica borrado.
 */
export function calcularTamanhoDoCanvas(
  janela: Dimensoes,
  densidadeDaTela: number,
  densidadeMaxima: number = DENSIDADE_MAXIMA,
): TamanhoDoCanvas {
  if (!(janela.largura > 0) || !(janela.altura > 0)) {
    throw new RangeError(`Janela sem tamanho: ${janela.largura}×${janela.altura}`);
  }
  const valida = Number.isFinite(densidadeDaTela) && densidadeDaTela >= 1 ? densidadeDaTela : 1;
  const densidade = Math.min(valida, densidadeMaxima);
  return {
    largura: Math.round(janela.largura * densidade),
    altura: Math.round(janela.altura * densidade),
    zoom: 1 / densidade,
    densidade,
  };
}
