import { z } from 'zod';
import { VERSAO_SAVE } from '../config/jogo';

/**
 * Formato do save na versão atual. Ao mudar o formato: aumente VERSAO_SAVE,
 * ajuste este esquema e registre em MIGRACOES a função que converte a versão
 * anterior (ex.: MIGRACOES[1] converte um save v1 em v2).
 */
export const SaveEsquema = z
  .object({
    versao: z.literal(VERSAO_SAVE),
    criadoEm: z.string().datetime(),
    atualizadoEm: z.string().datetime(),
    sessoes: z.number().int().min(0),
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

/** Migrações por versão de origem. Vazio enquanto só existe a versão 1. */
export const MIGRACOES: Readonly<Record<number, Migracao>> = {};

export function criarSaveNovo(agora: Date): Save {
  const instante = agora.toISOString();
  return { versao: VERSAO_SAVE, criadoEm: instante, atualizadoEm: instante, sessoes: 0 };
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
