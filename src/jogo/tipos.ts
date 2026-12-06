/** Função do jogador no dia: cuida da cozinha ou do salão. A outra função fica com um ajudante automático. */
export type Papel = 'cozinha' | 'salao';

export interface DefinicaoMenu {
  id: string;
  temaId: string;
  /** Nome curto para a interface, por exemplo "Oriental 1". */
  nome: string;
  entrada: string;
  pratoPrincipal: string;
  sobremesa: string;
  preco: number;
  custoPorcao: number;
}
