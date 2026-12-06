import { ALTURA_PAREDE, CELULA, SALA, TELA_BASE } from '../config/jogo';

export interface Ponto {
  x: number;
  y: number;
}
export interface Celula {
  coluna: number;
  linha: number;
}

const meiaLargura = CELULA.largura / 2;
const meiaAltura = CELULA.altura / 2;

/**
 * Ponto do mundo onde fica o centro da célula (0, 0). A sala (piso e paredes) fica
 * centralizada na área segura. A coluna aumenta para baixo e à direita; a linha, para baixo e à esquerda.
 */
export const ORIGEM: Ponto = {
  x: TELA_BASE.largura / 2 - ((SALA.colunas - SALA.linhas) * meiaLargura) / 2,
  y:
    TELA_BASE.altura / 2 -
    ((SALA.colunas + SALA.linhas) * meiaAltura + ALTURA_PAREDE) / 2 +
    meiaAltura +
    ALTURA_PAREDE,
};

/** Centro de uma célula (aceita coordenadas fracionárias, por exemplo, o meio de dois itens). */
export function gradeParaMundo(coluna: number, linha: number, origem: Ponto = ORIGEM): Ponto {
  return {
    x: origem.x + (coluna - linha) * meiaLargura,
    y: origem.y + (coluna + linha) * meiaAltura,
  };
}

/** Coordenadas fracionárias da grade para um ponto do mundo. */
export function mundoParaGrade(x: number, y: number, origem: Ponto = ORIGEM): { coluna: number; linha: number } {
  const dx = (x - origem.x) / meiaLargura;
  const dy = (y - origem.y) / meiaAltura;
  return { coluna: (dy + dx) / 2, linha: (dy - dx) / 2 };
}

/** Célula que contém o ponto do mundo. */
export function celulaNoPonto(x: number, y: number, origem: Ponto = ORIGEM): Celula {
  const { coluna, linha } = mundoParaGrade(x, y, origem);
  // "+ 0" troca -0 por 0, para a célula servir de chave e de comparação.
  return { coluna: Math.round(coluna) + 0, linha: Math.round(linha) + 0 };
}

/**
 * Ordem de desenho: quanto maior, mais à frente. Para um item que ocupa vários
 * quadrados, vale a soma da célula mais à frente; um personagem usa a própria posição.
 */
export function profundidade(coluna: number, linha: number, colunas = 1, linhas = 1): number {
  return coluna + linha + colunas + linhas - 2;
}

/** Vértices do losango de uma célula (ou de um bloco de células), para desenhar realces. */
export function losango(coluna: number, linha: number, colunas = 1, linhas = 1, origem: Ponto = ORIGEM): Ponto[] {
  const topo = gradeParaMundo(coluna - 0.5, linha - 0.5, origem);
  const direita = gradeParaMundo(coluna + colunas - 0.5, linha - 0.5, origem);
  const base = gradeParaMundo(coluna + colunas - 0.5, linha + linhas - 0.5, origem);
  const esquerda = gradeParaMundo(coluna - 0.5, linha + linhas - 0.5, origem);
  return [topo, direita, base, esquerda];
}
