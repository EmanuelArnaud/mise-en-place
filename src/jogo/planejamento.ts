import { SERVICO } from '../config/jogo';
import { buscarCaminho } from '../core/caminho';
import type { Celula } from '../core/isometrica';
import { acharEstacoes, assentosAlcancaveis } from './layout';
import type { Partida } from './partida';

export interface Requisito {
  id: 'fogao' | 'preparo' | 'assento' | 'menus' | 'estoque';
  ok: boolean;
  texto: string;
}

/** O que falta para abrir o restaurante. O dia só começa com todos os requisitos cumpridos. */
export function verificarRequisitos(partida: Partida, entrada: Celula): Requisito[] {
  const sala = partida.sala;
  const grade = sala.grade();
  const estacoes = acharEstacoes(sala);
  const alcancavel = (tipo: 'fogao' | 'preparo') =>
    estacoes.some((e) => e.tipo === tipo && buscarCaminho(grade, entrada, e.celula, { ate: 'adjacente' }) !== null);
  const escolhidos = partida.dia.menusEscolhidos;
  const porcoes = escolhidos.reduce((total, id) => total + partida.porcoes(id), 0);
  return [
    { id: 'fogao', ok: alcancavel('fogao'), texto: 'Um fogão na sala' },
    { id: 'preparo', ok: alcancavel('preparo'), texto: 'Uma bancada ou balcão' },
    { id: 'assento', ok: assentosAlcancaveis(sala, entrada).length > 0, texto: 'Uma mesa com cadeira ao lado' },
    { id: 'menus', ok: escolhidos.length === SERVICO.maxMenus, texto: `${SERVICO.maxMenus} menus escolhidos (${escolhidos.length}/${SERVICO.maxMenus})` },
    { id: 'estoque', ok: porcoes > 0, texto: 'Ingredientes: ao menos 1 porção' },
  ];
}

export function podeComecar(requisitos: readonly Requisito[]): boolean {
  return requisitos.every((r) => r.ok);
}
