import type { Celula } from './isometrica';

export interface Grade {
  colunas: number;
  linhas: number;
  bloqueada(coluna: number, linha: number): boolean;
}

export interface OpcoesCaminho {
  /**
   * "exato": o destino precisa estar livre.
   * "adjacente": vai até a célula livre ao lado do destino mais fácil de alcançar,
   * útil para chegar perto de um fogão ou de uma mesa, que são células ocupadas.
   */
  ate?: 'exato' | 'adjacente';
}

const VIZINHOS = [
  { dc: 0, dl: -1, custo: 1 },
  { dc: 1, dl: 0, custo: 1 },
  { dc: 0, dl: 1, custo: 1 },
  { dc: -1, dl: 0, custo: 1 },
  { dc: 1, dl: -1, custo: Math.SQRT2 },
  { dc: 1, dl: 1, custo: Math.SQRT2 },
  { dc: -1, dl: 1, custo: Math.SQRT2 },
  { dc: -1, dl: -1, custo: Math.SQRT2 },
] as const;

function dentro(grade: Grade, coluna: number, linha: number): boolean {
  return coluna >= 0 && linha >= 0 && coluna < grade.colunas && linha < grade.linhas;
}

function livre(grade: Grade, coluna: number, linha: number): boolean {
  return dentro(grade, coluna, linha) && !grade.bloqueada(coluna, linha);
}

/**
 * Caminho mais curto (8 direções, sem cortar quina de obstáculo) da origem até o
 * destino, ambos incluídos. Devolve null se não houver caminho.
 */
export function buscarCaminho(
  grade: Grade,
  origem: Celula,
  destino: Celula,
  opcoes: OpcoesCaminho = {},
): Celula[] | null {
  const modo = opcoes.ate ?? 'exato';
  if (!dentro(grade, origem.coluna, origem.linha) || !dentro(grade, destino.coluna, destino.linha)) return null;

  const chave = (c: number, l: number) => l * grade.colunas + c;
  const objetivos = new Set<number>();
  if (livre(grade, destino.coluna, destino.linha)) {
    objetivos.add(chave(destino.coluna, destino.linha));
  } else if (modo === 'adjacente') {
    for (const [dc, dl] of [[0, -1], [1, 0], [0, 1], [-1, 0]] as const) {
      const c = destino.coluna + dc;
      const l = destino.linha + dl;
      if (livre(grade, c, l)) objetivos.add(chave(c, l));
    }
  }
  if (objetivos.size === 0) return null;

  // Busca de custo uniforme (a sala é pequena; não precisa de heurística).
  const custo = new Map<number, number>([[chave(origem.coluna, origem.linha), 0]]);
  const anterior = new Map<number, number>();
  const aberta: Array<{ c: number; l: number; custo: number }> = [{ c: origem.coluna, l: origem.linha, custo: 0 }];
  const fechada = new Set<number>();

  while (aberta.length > 0) {
    let melhor = 0;
    for (let i = 1; i < aberta.length; i++) {
      if (aberta[i]!.custo < aberta[melhor]!.custo) melhor = i;
    }
    const atual = aberta.splice(melhor, 1)[0]!;
    const k = chave(atual.c, atual.l);
    if (fechada.has(k)) continue;
    fechada.add(k);

    if (objetivos.has(k)) {
      const caminho: Celula[] = [];
      let cursor: number | undefined = k;
      while (cursor !== undefined) {
        caminho.push({ coluna: cursor % grade.colunas, linha: Math.floor(cursor / grade.colunas) });
        cursor = anterior.get(cursor);
      }
      return caminho.reverse();
    }

    for (const v of VIZINHOS) {
      const c = atual.c + v.dc;
      const l = atual.l + v.dl;
      if (!livre(grade, c, l)) continue;
      if (v.dc !== 0 && v.dl !== 0 && (!livre(grade, atual.c + v.dc, atual.l) || !livre(grade, atual.c, atual.l + v.dl))) {
        continue; // não corta a quina de um obstáculo
      }
      const novo = atual.custo + v.custo;
      const kv = chave(c, l);
      if (novo < (custo.get(kv) ?? Infinity)) {
        custo.set(kv, novo);
        anterior.set(kv, k);
        aberta.push({ c, l, custo: novo });
      }
    }
  }
  return null;
}

/** Célula livre mais próxima da preferida, procurando em anéis crescentes. Null se a grade estiver cheia. */
export function celulaLivreMaisProxima(grade: Grade, preferida: Celula): Celula | null {
  for (let raio = 0; raio < Math.max(grade.colunas, grade.linhas); raio++) {
    for (let dl = -raio; dl <= raio; dl++) {
      for (let dc = -raio; dc <= raio; dc++) {
        if (Math.max(Math.abs(dc), Math.abs(dl)) !== raio) continue;
        const c = preferida.coluna + dc;
        const l = preferida.linha + dl;
        if (livre(grade, c, l)) return { coluna: c, linha: l };
      }
    }
  }
  return null;
}
