import { describe, expect, it } from 'vitest';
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

describe('esquemas', () => {
  const menuValido = { id: 'arabe-1', temaId: 'arabe', entrada: 'Falafel', pratoPrincipal: 'Kafta', sobremesa: 'Baklava' };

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
