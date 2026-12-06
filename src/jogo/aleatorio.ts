/** Sorteio que devolve um número em [0, 1). */
export type Aleatorio = () => number;

/** Gerador com semente (mulberry32): a mesma semente repete o mesmo dia, o que facilita os testes. */
export function criarAleatorio(semente: number): Aleatorio {
  let estado = semente >>> 0;
  return () => {
    estado = (estado + 0x6d2b79f5) >>> 0;
    let t = estado;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function sortearEntre(aleatorio: Aleatorio, minimo: number, maximo: number): number {
  return minimo + aleatorio() * (maximo - minimo);
}
