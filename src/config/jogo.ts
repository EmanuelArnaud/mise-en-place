/** Tela de referência do jogo: horizontal, 16:9. O jogável fica dentro dela. */
export const TELA_BASE = { largura: 1280, altura: 720 } as const;

/** Versão do formato do save. Aumente junto com uma migração em src/save/esquema.ts. */
export const VERSAO_SAVE = 3;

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

/**
 * Entrada do restaurante, na porta desenhada na parede da esquerda. Os clientes aparecem e
 * saem por ela, então as duas células ficam sempre livres de móveis.
 */
export const ENTRADA = {
  celulas: [
    { coluna: 0, linha: 4 },
    { coluna: 0, linha: 5 },
  ],
  aparece: { coluna: 0, linha: 5 },
} as const;

/** Regras provisórias do dia de serviço (tempos em segundos), para ajustar no balanceamento. */
export const SERVICO = {
  duracaoPreparo: 60,
  duracaoServico: 300, // tempo em que chegam clientes
  tempoExtra: 60, // depois disso, quem ficou na sala tem este tempo para terminar
  intervaloChegada: { min: 10, max: 18 },
  duracaoPreparoEstacao: 3,
  multiplicadorSemPreparo: 1.5, // uma estação que não foi preparada cozinha mais devagar
  duracaoEtapa: { entrada: 5, prato: 9, sobremesa: 5 },
  tempoComer: 18,
  paciencia: { pedido: 40, comida: 70, conta: 30 },
  velocidadeCliente: 3.2, // células por segundo
  maxMenus: 3,
  porcoesPorCompra: [5, 10],
} as const;
