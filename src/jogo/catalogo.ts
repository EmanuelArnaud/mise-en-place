import type { DadosJogo } from '../dados/esquemas';
import type { DefinicaoItem } from './sala';
import type { DefinicaoMenu } from './tipos';

export function montarDefinicoesItens(dados: DadosJogo): Map<string, DefinicaoItem> {
  return new Map(
    dados.itens.map((i) => [
      i.id,
      {
        id: i.id,
        nome: i.nome,
        categoriaId: i.categoriaId,
        sprite: i.sprite,
        colunas: i.colunas,
        linhas: i.linhas,
        custo: i.custo,
        ...(i.funcao ? { funcao: i.funcao } : {}),
      },
    ]),
  );
}

/** O nome curto de um menu é o do tema mais a ordem dele no tema (ex.: "Oriental 2"). */
export function montarDefinicoesMenus(dados: DadosJogo): Map<string, DefinicaoMenu> {
  const nomesTemas = new Map(dados.temas.map((t) => [t.id, t.nome]));
  const contagem = new Map<string, number>();
  return new Map(
    dados.menus.map((m) => {
      const n = (contagem.get(m.temaId) ?? 0) + 1;
      contagem.set(m.temaId, n);
      return [
        m.id,
        {
          id: m.id,
          temaId: m.temaId,
          nome: `${nomesTemas.get(m.temaId) ?? m.temaId} ${n}`,
          entrada: m.entrada,
          pratoPrincipal: m.pratoPrincipal,
          sobremesa: m.sobremesa,
          preco: m.preco,
          custoPorcao: m.custoPorcao,
        },
      ];
    }),
  );
}
