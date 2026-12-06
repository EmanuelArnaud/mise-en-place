import { z } from 'zod';

// Todo id usa minúsculas, números e hífens (ex.: "oriental-1").
const id = z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, 'use minúsculas, números e hífens');
const texto = z.string().trim().min(1, 'texto vazio');

export const TemaEsquema = z.object({ id, nome: texto }).strict();

/**
 * Um menu é uma refeição completa; as bebidas são padrão e ficam fora dos dados.
 * "preco" é o que o cliente paga e "custoPorcao" é o custo dos ingredientes de uma porção (provisórios).
 */
export const MenuEsquema = z
  .object({
    id,
    temaId: id,
    entrada: texto,
    pratoPrincipal: texto,
    sobremesa: texto,
    preco: z.number().int().min(0),
    custoPorcao: z.number().int().min(0),
  })
  .strict();

export const CategoriaEsquema = z.object({ id, nome: texto }).strict();

/** Atributo 01 = físico (ex.: confortável); atributo 02 = cultural (ex.: árabe). */
export const AtributoEsquema = z
  .object({ id, nome: texto, tipo: z.enum(['fisico', 'cultural']) })
  .strict();

/** A subcategoria é o que determina os atributos de um item. */
export const SubcategoriaEsquema = z
  .object({ id, categoriaId: id, nome: texto, atributos: z.array(id) })
  .strict();

/**
 * Item que o jogador pode comprar e colocar na sala. "sprite" é o nome do arquivo em
 * public/assets/kenney/furniture (sem ângulo nem extensão). "colunas" e "linhas" são o
 * espaço ocupado na grade na rotação inicial; "custo" é em moeda do jogo (provisório).
 * "funcao" diz para que o item serve no dia de serviço: mesa e assento (onde o cliente senta),
 * preparo (bancada de entrada e sobremesa) e fogão (prato principal). A subcategoria, que
 * define os atributos, entra na Fase 3.
 */
export const ItemEsquema = z
  .object({
    id,
    nome: texto,
    categoriaId: id,
    subcategoriaId: id.optional(),
    gratuito: z.boolean(),
    sprite: z.string().regex(/^[A-Za-z][A-Za-z0-9]*$/, 'nome do arquivo do sprite, sem ângulo nem extensão'),
    colunas: z.number().int().min(1).max(6),
    linhas: z.number().int().min(1).max(6),
    custo: z.number().int().min(0),
    funcao: z.enum(['mesa', 'assento', 'preparo', 'fogao']).optional(),
  })
  .strict();

/**
 * Conjuntos de dados carregados de public/dados/. Para criar um novo conjunto,
 * basta um esquema, um arquivo JSON e uma linha aqui.
 */
export const CONJUNTOS = {
  temas: { arquivo: 'temas.json', esquema: z.array(TemaEsquema) },
  menus: { arquivo: 'menus.json', esquema: z.array(MenuEsquema) },
  categorias: { arquivo: 'categorias.json', esquema: z.array(CategoriaEsquema) },
  atributos: { arquivo: 'atributos.json', esquema: z.array(AtributoEsquema) },
  subcategorias: { arquivo: 'subcategorias.json', esquema: z.array(SubcategoriaEsquema) },
  itens: { arquivo: 'itens.json', esquema: z.array(ItemEsquema) },
} as const;

export type NomeConjunto = keyof typeof CONJUNTOS;
export type DadosJogo = { [K in NomeConjunto]: z.infer<(typeof CONJUNTOS)[K]['esquema']> };

export const NOMES_CONJUNTOS = Object.keys(CONJUNTOS) as NomeConjunto[];
