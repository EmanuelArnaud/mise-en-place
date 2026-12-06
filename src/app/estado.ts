import type { Celula } from '../core/isometrica';
import type { Contexto } from './iniciar';

export function resumir(contexto: Contexto): string {
  const { dados, save, persistente } = contexto;
  const armazenamento = persistente ? 'persistente' : 'só em memória (não sobrevive ao recarregar)';
  return (
    `Dados carregados: ${dados.temas.length} temas, ${dados.menus.length} menus, ` +
    `${dados.categorias.length} categorias. Sessão nº ${save.sessoes}, save ${armazenamento}.`
  );
}

/** Publica o resultado da inicialização no HTML, para leitores de tela e testes. */
export function publicarEstado(doc: Document, contexto: Contexto): void {
  const elemento = doc.getElementById('estado');
  if (!elemento) return;
  elemento.textContent = resumir(contexto);
  elemento.dataset['pronto'] = 'true';
  elemento.dataset['temas'] = String(contexto.dados.temas.length);
  elemento.dataset['menus'] = String(contexto.dados.menus.length);
  elemento.dataset['sessoes'] = String(contexto.save.sessoes);
  elemento.dataset['persistente'] = String(contexto.persistente);
  elemento.dataset['origem'] = contexto.origemSave;
}

/** Mostra o erro na página (e no console), com a lista de problemas dos dados. */
export function publicarErro(doc: Document, erro: unknown): void {
  console.error(erro);
  const estado = doc.getElementById('estado');
  if (estado) {
    estado.textContent = 'Falha ao iniciar.';
    estado.dataset['pronto'] = 'false';
  }
  const caixa = doc.getElementById('erro');
  if (caixa) {
    caixa.hidden = false;
    caixa.textContent = erro instanceof Error ? erro.message : String(erro);
  }
}

export interface ProgressoDia {
  numero: number;
  papel: string;
  menus: number;
  porcoes: number;
}

export interface ProgressoServico {
  fase: string;
  atendidos: number;
  perdidos: number;
  receita: number;
  /** Onde o jogador pode clicar agora: [coluna, linha, tipo]. */
  acoes: Array<[number, number, string]>;
}

export interface Progresso {
  modo: string;
  dinheiro: number;
  itens: number;
  personagem: Celula;
  movendo: boolean;
  mao?: string;
  selecionado?: number;
  dia: ProgressoDia;
  servico?: ProgressoServico;
}

/** Publica o andamento do jogo no HTML, para testes automáticos e leitores de tela. */
export function publicarProgresso(doc: Document, progresso: Progresso): void {
  const elemento = doc.getElementById('estado');
  if (!elemento) return;
  elemento.dataset['modo'] = progresso.modo;
  elemento.dataset['dinheiro'] = String(progresso.dinheiro);
  elemento.dataset['itens'] = String(progresso.itens);
  elemento.dataset['personagem'] = `${progresso.personagem.coluna},${progresso.personagem.linha}`;
  elemento.dataset['movendo'] = String(progresso.movendo);
  elemento.dataset['mao'] = progresso.mao ?? '';
  elemento.dataset['selecionado'] = progresso.selecionado === undefined ? '' : String(progresso.selecionado);
  elemento.dataset['dia'] = String(progresso.dia.numero);
  elemento.dataset['papel'] = progresso.dia.papel;
  elemento.dataset['menus'] = String(progresso.dia.menus);
  elemento.dataset['porcoes'] = String(progresso.dia.porcoes);
  elemento.dataset['fase'] = progresso.servico?.fase ?? '';
  elemento.dataset['atendidos'] = String(progresso.servico?.atendidos ?? 0);
  elemento.dataset['perdidos'] = String(progresso.servico?.perdidos ?? 0);
  elemento.dataset['receita'] = String(progresso.servico?.receita ?? 0);
  elemento.dataset['acoes'] = JSON.stringify(progresso.servico?.acoes ?? []);
}
