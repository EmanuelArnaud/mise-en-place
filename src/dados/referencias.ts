import { NOMES_CONJUNTOS, type DadosJogo } from './esquemas';

function repetidos(ids: readonly string[]): string[] {
  const vistos = new Set<string>();
  const achados = new Set<string>();
  for (const id of ids) {
    if (vistos.has(id)) achados.add(id);
    vistos.add(id);
  }
  return [...achados];
}

/** Confere ids únicos e referências entre conjuntos. Devolve uma lista de problemas (vazia = ok). */
export function validarReferencias(dados: DadosJogo): string[] {
  const problemas: string[] = [];

  for (const nome of NOMES_CONJUNTOS) {
    const ids = (dados[nome] as ReadonlyArray<{ id: string }>).map((e) => e.id);
    for (const repetido of repetidos(ids)) {
      problemas.push(`${nome}: id repetido "${repetido}"`);
    }
  }

  const temas = new Set(dados.temas.map((t) => t.id));
  for (const menu of dados.menus) {
    if (!temas.has(menu.temaId)) {
      problemas.push(`menus: "${menu.id}" aponta para o tema inexistente "${menu.temaId}"`);
    }
  }

  const categorias = new Set(dados.categorias.map((c) => c.id));
  const atributos = new Set(dados.atributos.map((a) => a.id));
  for (const sub of dados.subcategorias) {
    if (!categorias.has(sub.categoriaId)) {
      problemas.push(`subcategorias: "${sub.id}" aponta para a categoria inexistente "${sub.categoriaId}"`);
    }
    for (const atributo of sub.atributos) {
      if (!atributos.has(atributo)) {
        problemas.push(`subcategorias: "${sub.id}" usa o atributo inexistente "${atributo}"`);
      }
    }
  }

  const subcategorias = new Map(dados.subcategorias.map((s) => [s.id, s] as const));
  for (const item of dados.itens) {
    if (!categorias.has(item.categoriaId)) {
      problemas.push(`itens: "${item.id}" aponta para a categoria inexistente "${item.categoriaId}"`);
    }
    if (item.subcategoriaId === undefined) continue;
    const sub = subcategorias.get(item.subcategoriaId);
    if (!sub) {
      problemas.push(`itens: "${item.id}" aponta para a subcategoria inexistente "${item.subcategoriaId}"`);
    } else if (sub.categoriaId !== item.categoriaId) {
      problemas.push(
        `itens: "${item.id}" está na categoria "${item.categoriaId}", mas a subcategoria "${sub.id}" pertence a "${sub.categoriaId}"`,
      );
    }
  }

  return problemas;
}
