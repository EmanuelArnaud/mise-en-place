import { z } from 'zod';
import { DINHEIRO_INICIAL, VERSAO_SAVE } from '../config/jogo';

const ItemColocadoEsquema = z
  .object({
    id: z.number().int().min(1),
    itemId: z.string().min(1),
    coluna: z.number().int().min(0),
    linha: z.number().int().min(0),
    rotacao: z.union([z.literal(0), z.literal(1), z.literal(2), z.literal(3)]),
  })
  .strict();

const DiaEsquema = z
  .object({
    numero: z.number().int().min(1),
    papel: z.enum(['cozinha', 'salao']),
    menusEscolhidos: z.array(z.string()).max(3),
    estoque: z.record(z.string(), z.number().int().min(0)),
  })
  .strict();

/**
 * Formato do save na versão atual. Ao mudar o formato: aumente VERSAO_SAVE,
 * ajuste este esquema e registre em MIGRACOES a função que converte a versão
 * anterior (ex.: MIGRACOES[2] converte um save v2 em v3).
 */
export const SaveEsquema = z
  .object({
    versao: z.literal(VERSAO_SAVE),
    criadoEm: z.string().datetime(),
    atualizadoEm: z.string().datetime(),
    sessoes: z.number().int().min(0),
    dinheiro: z.number().int().min(0),
    sala: z.object({ itens: z.array(ItemColocadoEsquema), proximoId: z.number().int().min(1) }).strict(),
    dia: DiaEsquema,
  })
  .strict();

export type Save = z.infer<typeof SaveEsquema>;

export class ErroSave extends Error {
  constructor(mensagem: string) {
    super(mensagem);
    this.name = 'ErroSave';
  }
}

export type Migracao = (anterior: Record<string, unknown>) => Record<string, unknown>;

/** Migrações por versão de origem. */
export const MIGRACOES: Readonly<Record<number, Migracao>> = {
  // v1 -> v2: entram o dinheiro e a sala montada pelo jogador.
  1: (anterior) => ({ ...anterior, dinheiro: DINHEIRO_INICIAL, sala: { itens: [], proximoId: 1 } }),
  // v2 -> v3: entram o dia, a função do jogador, os menus escolhidos e o estoque de ingredientes.
  2: (anterior) => ({ ...anterior, dia: { numero: 1, papel: 'salao', menusEscolhidos: [], estoque: {} } }),
};

export function criarSaveNovo(agora: Date): Save {
  const instante = agora.toISOString();
  return {
    versao: VERSAO_SAVE,
    criadoEm: instante,
    atualizadoEm: instante,
    sessoes: 0,
    dinheiro: DINHEIRO_INICIAL,
    sala: { itens: [], proximoId: 1 },
    dia: { numero: 1, papel: 'salao', menusEscolhidos: [], estoque: {} },
  };
}

/** Leva um save de qualquer versão antiga até a versão atual, uma migração por vez. */
export function migrarSave(
  bruto: unknown,
  migracoes: Readonly<Record<number, Migracao>> = MIGRACOES,
  versaoAtual: number = VERSAO_SAVE,
): Record<string, unknown> {
  if (typeof bruto !== 'object' || bruto === null || Array.isArray(bruto)) {
    throw new ErroSave('o save não é um objeto');
  }
  let atual = bruto as Record<string, unknown>;
  const declarada = atual['versao'];
  if (typeof declarada !== 'number' || !Number.isInteger(declarada) || declarada < 1) {
    throw new ErroSave('versão do save ausente ou inválida');
  }
  if (declarada > versaoAtual) {
    throw new ErroSave(`o save é da versão ${declarada}, mais nova que a do jogo (${versaoAtual})`);
  }
  let versao: number = declarada;
  while (versao < versaoAtual) {
    const migrar = migracoes[versao];
    if (!migrar) throw new ErroSave(`falta a migração da versão ${versao} para ${versao + 1}`);
    atual = { ...migrar(atual), versao: versao + 1 };
    versao += 1;
  }
  return atual;
}
