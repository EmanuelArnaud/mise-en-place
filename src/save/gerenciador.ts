import { CHAVE_SAVE } from '../config/jogo';
import type { Armazenamento } from './armazenamento';
import { criarSaveNovo, migrarSave, SaveEsquema, type Save } from './esquema';

/** novo = não havia save; existente = lido (e migrado, se preciso); recuperado = save ilegível, recomeçou. */
export type OrigemSave = 'novo' | 'existente' | 'recuperado';

export interface ResultadoCarga {
  save: Save;
  origem: OrigemSave;
}

export class GerenciadorSave {
  constructor(
    private readonly armazenamento: Armazenamento,
    private readonly agora: () => Date = () => new Date(),
    private readonly chave: string = CHAVE_SAVE,
  ) {}

  get persistente(): boolean {
    return this.armazenamento.persistente;
  }

  /**
   * Lê, migra e valida o save. Se estiver ilegível, guarda o original em
   * "{chave}-corrompido" (a cópia mais recente) e começa um save novo.
   */
  async carregar(): Promise<ResultadoCarga> {
    const bruto = await this.armazenamento.ler(this.chave);
    if (bruto === undefined) return { save: criarSaveNovo(this.agora()), origem: 'novo' };
    try {
      const save = SaveEsquema.parse(migrarSave(JSON.parse(bruto)));
      return { save, origem: 'existente' };
    } catch {
      await this.armazenamento.gravar(`${this.chave}-corrompido`, bruto);
      return { save: criarSaveNovo(this.agora()), origem: 'recuperado' };
    }
  }

  async salvar(save: Save): Promise<void> {
    const valido = SaveEsquema.parse(save);
    await this.armazenamento.gravar(this.chave, JSON.stringify(valido));
  }

  /** Conta uma abertura do jogo e grava. Usado para provar que o save local funciona. */
  async registrarSessao(): Promise<ResultadoCarga> {
    const { save, origem } = await this.carregar();
    const proximo: Save = { ...save, sessoes: save.sessoes + 1, atualizadoEm: this.agora().toISOString() };
    await this.salvar(proximo);
    return { save: proximo, origem };
  }
}
