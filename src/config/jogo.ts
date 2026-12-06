/** Tela de referência do jogo: horizontal, 16:9. O jogável fica dentro dela. */
export const TELA_BASE = { largura: 1280, altura: 720 } as const;

/** Versão do formato do save. Aumente junto com uma migração em src/save/esquema.ts. */
export const VERSAO_SAVE = 2;

export const NOME_BANCO = 'titulo-do-jogo';
export const CHAVE_SAVE = 'save';

/**
 * Arte original (Kenney Furniture Kit, câmera a cerca de 45°): uma célula da grade
 * (0,9 m) mede 104×74 px, proporção de cerca de 1,4:1, e uma parede tem 138 px acima do piso.
 */
export const ARTE = { celulaLargura: 104, celulaAltura: 74, alturaParede: 138 } as const;

/** Escala dos sprites no jogo (provisória). A arte final deve vir em 2× da base. */
export const ESCALA_SPRITE = 0.75;

/** Tamanho da célula da grade em pixels do mundo (1280×720). */
export const CELULA = {
  largura: ARTE.celulaLargura * ESCALA_SPRITE,
  altura: ARTE.celulaAltura * ESCALA_SPRITE,
} as const;
export const ALTURA_PAREDE = ARTE.alturaParede * ESCALA_SPRITE;

/** Sala fixa do MVP, em células de 0,9 m (tamanho provisório). Precisa ter números pares: piso e paredes usam peças de 2×2. */
export const SALA = { colunas: 10, linhas: 8 } as const;

/** Valores de economia provisórios, para ajustar no balanceamento. */
export const DINHEIRO_INICIAL = 1000;
export const REEMBOLSO = 1; // fração do custo devolvida ao remover um item

/** Velocidade do personagem, em células por segundo. */
export const VELOCIDADE_PERSONAGEM = 4.5;
