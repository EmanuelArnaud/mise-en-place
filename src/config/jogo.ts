/** Tela de referência do jogo: horizontal, 16:9. O jogável fica dentro dela. */
export const TELA_BASE = { largura: 1280, altura: 720 } as const;

/** Versão do formato do save. Aumente junto com uma migração em src/save/esquema.ts. */
export const VERSAO_SAVE = 1;

export const NOME_BANCO = 'titulo-do-jogo';
export const CHAVE_SAVE = 'save';
