import { CONJUNTOS, NOMES_CONJUNTOS, type DadosJogo } from './esquemas';
import { validarReferencias } from './referencias';

export interface RespostaMinima {
  ok: boolean;
  status: number;
  json(): Promise<unknown>;
}
export type Buscador = (url: string) => Promise<RespostaMinima>;

export class ErroDeDados extends Error {
  readonly problemas: readonly string[];

  constructor(problemas: readonly string[]) {
    super(
      `Dados inválidos (${problemas.length} problema${problemas.length === 1 ? '' : 's'}):\n- ${problemas.join('\n- ')}`,
    );
    this.name = 'ErroDeDados';
    this.problemas = problemas;
  }
}

interface ResultadoConjunto {
  nome: string;
  valor?: unknown;
  problemas: string[];
}

/**
 * Carrega e valida todos os conjuntos de {baseUrl}dados/. Junta os problemas de
 * todos os arquivos antes de falhar, para corrigir tudo de uma vez.
 */
export async function carregarDados(
  baseUrl: string,
  buscar: Buscador = (url) => fetch(url),
): Promise<DadosJogo> {
  const base = baseUrl.endsWith('/') ? baseUrl : `${baseUrl}/`;

  const resultados = await Promise.all(
    NOMES_CONJUNTOS.map(async (nome): Promise<ResultadoConjunto> => {
      const { arquivo, esquema } = CONJUNTOS[nome];
      try {
        const resposta = await buscar(`${base}dados/${arquivo}`);
        if (!resposta.ok) {
          return { nome, problemas: [`${arquivo}: não foi possível carregar (HTTP ${resposta.status})`] };
        }
        const analise = esquema.safeParse(await resposta.json());
        if (!analise.success) {
          return {
            nome,
            problemas: analise.error.issues.map(
              (i) => `${arquivo}: ${i.path.length > 0 ? `${i.path.join('.')}: ` : ''}${i.message}`,
            ),
          };
        }
        return { nome, valor: analise.data, problemas: [] };
      } catch (erro) {
        return { nome, problemas: [`${arquivo}: ${erro instanceof Error ? erro.message : String(erro)}`] };
      }
    }),
  );

  const problemas = resultados.flatMap((r) => r.problemas);
  if (problemas.length > 0) throw new ErroDeDados(problemas);

  const dados = Object.fromEntries(resultados.map((r) => [r.nome, r.valor])) as DadosJogo;
  const referencias = validarReferencias(dados);
  if (referencias.length > 0) throw new ErroDeDados(referencias);
  return dados;
}
