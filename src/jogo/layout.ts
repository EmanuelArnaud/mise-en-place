import { buscarCaminho } from '../core/caminho';
import type { Celula } from '../core/isometrica';
import type { ItemColocado, Sala } from './sala';

export type TipoEstacao = 'preparo' | 'fogao';

export interface Assento {
  /** Id do item (cadeira ou banco) na sala. */
  itemId: number;
  celula: Celula;
}

export interface DadosEstacao {
  itemId: number;
  tipo: TipoEstacao;
  celula: Celula;
}

const ORTOGONAIS = [
  [0, -1],
  [1, 0],
  [0, 1],
  [-1, 0],
] as const;

function comFuncao(sala: Sala, funcao: string): ItemColocado[] {
  return sala.itens().filter((i) => sala.definicao(i.itemId)?.funcao === funcao);
}

/** Cadeiras e bancos com uma mesa logo ao lado: os lugares onde um cliente pode sentar. */
export function acharAssentos(sala: Sala): Assento[] {
  return comFuncao(sala, 'assento')
    .filter((item) =>
      ORTOGONAIS.some(([dc, dl]) => {
        const vizinho = sala.ocupante(item.coluna + dc, item.linha + dl);
        return vizinho !== undefined && sala.definicao(vizinho.itemId)?.funcao === 'mesa';
      }),
    )
    .map((item) => ({ itemId: item.id, celula: { coluna: item.coluna, linha: item.linha } }));
}

/** Assentos que um cliente que entra pela porta consegue alcançar a pé. */
export function assentosAlcancaveis(sala: Sala, entrada: Celula): Assento[] {
  const grade = sala.grade();
  return acharAssentos(sala).filter((a) => buscarCaminho(grade, entrada, a.celula, { ate: 'adjacente' }) !== null);
}

/** Bancadas (preparo) e fogões (prato principal) da sala. */
export function acharEstacoes(sala: Sala): DadosEstacao[] {
  const estacoes: DadosEstacao[] = [];
  for (const item of sala.itens()) {
    const funcao = sala.definicao(item.itemId)?.funcao;
    if (funcao === 'preparo' || funcao === 'fogao') {
      estacoes.push({ itemId: item.id, tipo: funcao, celula: { coluna: item.coluna, linha: item.linha } });
    }
  }
  return estacoes;
}
