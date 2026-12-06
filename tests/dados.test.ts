import { existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { ANGULOS_ROTACAO } from '../src/jogo/sala';
import { CONJUNTOS, MenuEsquema, NOMES_CONJUNTOS } from '../src/dados/esquemas';
import { validarReferencias } from '../src/dados/referencias';
import { dadosMinimos, lerDadosReais, lerJson } from './ajudas';

describe('arquivos de dados reais', () => {
  it('todos passam no esquema do seu conjunto', () => {
    for (const nome of NOMES_CONJUNTOS) {
      const { arquivo, esquema } = CONJUNTOS[nome];
      const resultado = esquema.safeParse(lerJson(arquivo));
      expect(resultado.success).toBe(true);
    }
  });

  it('não têm ids repetidos nem referências quebradas', () => {
    expect(validarReferencias(lerDadosReais())).toEqual([]);
  });

  it('cumprem o conteúdo definido para o MVP: 5 temas e 15 menus, 3 por tema', () => {
    const { temas, menus } = lerDadosReais();
    expect(temas.map((t) => t.nome)).toEqual(['Oriental', 'Modernista', 'Intimista', 'Árabe', 'Francês']);
    expect(menus).toHaveLength(15);
    for (const tema of temas) {
      expect(menus.filter((m) => m.temaId === tema.id)).toHaveLength(3);
    }
  });
});

describe('catálogo de itens do MVP', () => {
  const { itens, categorias } = lerDadosReais();
  const pastaArte = new URL('../public/assets/kenney/furniture/', import.meta.url);

  it('tem 15 itens, todos gratuitos, com custo e espaço válidos', () => {
    expect(itens).toHaveLength(15);
    for (const item of itens) {
      expect(item.gratuito).toBe(true);
      expect(item.custo).toBeGreaterThan(0);
      expect(item.colunas * item.linhas).toBeLessThanOrEqual(2);
    }
  });

  it('tem móveis para cada função do dia de serviço: mesa, assento, preparo e fogão', () => {
    for (const funcao of ['mesa', 'assento', 'preparo', 'fogao']) {
      expect(itens.some((i) => i.funcao === funcao)).toBe(true);
    }
  });

  it('tem preço e custo de porção em todos os menus, com lucro por cliente', () => {
    for (const menu of lerDadosReais().menus) {
      expect(menu.preco).toBeGreaterThan(menu.custoPorcao);
      expect(menu.custoPorcao).toBeGreaterThan(0);
    }
  });

  it('usa só categorias que existem', () => {
    const ids = categorias.map((c) => c.id);
    for (const item of itens) expect(ids).toContain(item.categoriaId);
  });

  it('tem os quatro sprites de cada item na pasta de arte', () => {
    for (const item of itens) {
      for (const angulo of ANGULOS_ROTACAO) {
        expect(existsSync(new URL(`${item.sprite}_${angulo}.png`, pastaArte))).toBe(true);
      }
    }
  });

  it('tem as peças fixas da sala e a licença do pack', () => {
    for (const nome of ['floorFull_SE', 'wall_SE', 'wall_SW', 'wallWindow_SE', 'wallWindow_SW', 'wallDoorway_SE']) {
      expect(existsSync(new URL(`${nome}.png`, pastaArte))).toBe(true);
    }
    expect(existsSync(new URL('License.txt', pastaArte))).toBe(true);
  });
});

describe('esquemas', () => {
  const menuValido = { id: 'arabe-1', temaId: 'arabe', entrada: 'Falafel', pratoPrincipal: 'Kafta', sobremesa: 'Baklava', preco: 60, custoPorcao: 24 };

  it('aceitam um menu completo', () => {
    expect(MenuEsquema.safeParse(menuValido).success).toBe(true);
  });

  it('rejeitam propriedades desconhecidas (erro de digitação no JSON)', () => {
    expect(MenuEsquema.safeParse({ ...menuValido, sobremese: 'Baklava' }).success).toBe(false);
  });

  it('rejeitam ids fora do padrão e textos vazios', () => {
    expect(MenuEsquema.safeParse({ ...menuValido, id: 'Árabe 1' }).success).toBe(false);
    expect(MenuEsquema.safeParse({ ...menuValido, entrada: '   ' }).success).toBe(false);
  });
});

describe('validarReferencias', () => {
  it('aceita dados mínimos coerentes', () => {
    expect(validarReferencias(dadosMinimos())).toEqual([]);
  });

  it('acusa menu apontando para tema inexistente', () => {
    const dados = dadosMinimos();
    dados.menus = [{ ...dados.menus[0]!, temaId: 'fantasma' }];
    expect(validarReferencias(dados).join('\n')).toContain('tema inexistente "fantasma"');
  });

  it('acusa ids repetidos', () => {
    const dados = dadosMinimos();
    dados.temas = [...dados.temas, ...dados.temas];
    expect(validarReferencias(dados).join('\n')).toContain('temas: id repetido "arabe"');
  });

  it('acusa subcategoria com atributo inexistente', () => {
    const dados = dadosMinimos();
    dados.subcategorias = [{ ...dados.subcategorias[0]!, atributos: ['luxuoso'] }];
    expect(validarReferencias(dados).join('\n')).toContain('atributo inexistente "luxuoso"');
  });

  it('acusa item cuja subcategoria é de outra categoria', () => {
    const dados = dadosMinimos();
    dados.categorias = [...dados.categorias, { id: 'cadeiras', nome: 'Cadeiras' }];
    dados.itens = [{ ...dados.itens[0]!, categoriaId: 'cadeiras' }];
    expect(validarReferencias(dados).join('\n')).toContain('pertence a "mesas"');
  });
});
