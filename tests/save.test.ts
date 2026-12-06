import { describe, expect, it } from 'vitest';
import { DINHEIRO_INICIAL } from '../src/config/jogo';
import { ArmazenamentoEmMemoria } from '../src/save/armazenamento';
import { criarSaveNovo, ErroSave, migrarSave, SaveEsquema } from '../src/save/esquema';
import { GerenciadorSave } from '../src/save/gerenciador';

const INSTANTE = new Date('2026-12-02T10:00:00.000Z');
const relogio = () => INSTANTE;

describe('GerenciadorSave', () => {
  it('começa um save novo quando não há nada gravado', async () => {
    const gerenciador = new GerenciadorSave(new ArmazenamentoEmMemoria(), relogio);
    const { save, origem } = await gerenciador.carregar();
    expect(origem).toBe('novo');
    expect(save).toEqual(criarSaveNovo(INSTANTE));
  });

  it('conta as sessões e as mantém entre aberturas', async () => {
    const armazenamento = new ArmazenamentoEmMemoria();
    const primeira = await new GerenciadorSave(armazenamento, relogio).registrarSessao();
    expect(primeira.save.sessoes).toBe(1);
    expect(primeira.origem).toBe('novo');

    const segunda = await new GerenciadorSave(armazenamento, relogio).registrarSessao();
    expect(segunda.save.sessoes).toBe(2);
    expect(segunda.origem).toBe('existente');
    expect(segunda.save.criadoEm).toBe(primeira.save.criadoEm);
  });

  it('guarda uma cópia e recomeça quando o save não é JSON', async () => {
    const armazenamento = new ArmazenamentoEmMemoria();
    await armazenamento.gravar('save', '{ quebrado');
    const { save, origem } = await new GerenciadorSave(armazenamento, relogio).carregar();
    expect(origem).toBe('recuperado');
    expect(save.sessoes).toBe(0);
    expect(await armazenamento.ler('save-corrompido')).toBe('{ quebrado');
  });

  it('guarda uma cópia e recomeça quando o save não passa no esquema', async () => {
    const armazenamento = new ArmazenamentoEmMemoria();
    const invalido = JSON.stringify({ versao: 1, sessoes: -3 });
    await armazenamento.gravar('save', invalido);
    const { origem } = await new GerenciadorSave(armazenamento, relogio).carregar();
    expect(origem).toBe('recuperado');
    expect(await armazenamento.ler('save-corrompido')).toBe(invalido);
  });

  it('migra um save da versão 1 até a atual, mantendo as sessões e dando dinheiro inicial, sala vazia e dia 1', async () => {
    const armazenamento = new ArmazenamentoEmMemoria();
    const v1 = { versao: 1, criadoEm: '2026-12-01T10:00:00.000Z', atualizadoEm: '2026-12-01T11:00:00.000Z', sessoes: 7 };
    await armazenamento.gravar('save', JSON.stringify(v1));
    const { save, origem } = await new GerenciadorSave(armazenamento, relogio).carregar();
    expect(origem).toBe('existente');
    expect(save.versao).toBe(3);
    expect(save.sessoes).toBe(7);
    expect(save.criadoEm).toBe(v1.criadoEm);
    expect(save.dinheiro).toBe(DINHEIRO_INICIAL);
    expect(save.sala).toEqual({ itens: [], proximoId: 1 });
    expect(save.dia).toEqual({ numero: 1, papel: 'salao', menusEscolhidos: [], estoque: {} });
  });

  it('migra um save da versão 2 sem perder dinheiro nem itens', async () => {
    const armazenamento = new ArmazenamentoEmMemoria();
    const v2 = {
      versao: 2, criadoEm: '2026-12-02T10:00:00.000Z', atualizadoEm: '2026-12-03T10:00:00.000Z', sessoes: 4, dinheiro: 640,
      sala: { itens: [{ id: 1, itemId: 'mesa-madeira', coluna: 3, linha: 2, rotacao: 1 }], proximoId: 2 },
    };
    await armazenamento.gravar('save', JSON.stringify(v2));
    const { save } = await new GerenciadorSave(armazenamento, relogio).carregar();
    expect(save.versao).toBe(3);
    expect(save.dinheiro).toBe(640);
    expect(save.sala).toEqual(v2.sala);
    expect(save.dia.numero).toBe(1);
  });

  it('guarda dinheiro e itens da sala entre aberturas', async () => {
    const armazenamento = new ArmazenamentoEmMemoria();
    const gerenciador = new GerenciadorSave(armazenamento, relogio);
    const { save } = await gerenciador.carregar();
    const alterado = { ...save, dinheiro: 640, sala: { itens: [{ id: 1, itemId: 'mesa-madeira', coluna: 3, linha: 2, rotacao: 1 as const }], proximoId: 2 } };
    await gerenciador.salvar(alterado);
    const { save: lido, origem } = await new GerenciadorSave(armazenamento, relogio).carregar();
    expect(origem).toBe('existente');
    expect(lido).toEqual(alterado);
  });

  it('grava um save que o esquema aceita', async () => {
    const armazenamento = new ArmazenamentoEmMemoria();
    await new GerenciadorSave(armazenamento, relogio).registrarSessao();
    const gravado = await armazenamento.ler('save');
    expect(SaveEsquema.safeParse(JSON.parse(gravado ?? 'null')).success).toBe(true);
  });
});

describe('migrarSave', () => {
  const v1 = { versao: 1, nome: 'a' };

  it('devolve o save como está quando já é da versão atual', () => {
    expect(migrarSave({ versao: 1, x: 1 }, {}, 1)).toEqual({ versao: 1, x: 1 });
  });

  it('aplica as migrações em ordem até a versão atual', () => {
    const migracoes = {
      1: (s: Record<string, unknown>) => ({ ...s, moedas: 0 }),
      2: (s: Record<string, unknown>) => ({ ...s, moedas: Number(s['moedas']) + 10 }),
    };
    expect(migrarSave(v1, migracoes, 3)).toEqual({ versao: 3, nome: 'a', moedas: 10 });
  });

  it('falha quando falta uma migração no caminho', () => {
    expect(() => migrarSave(v1, {}, 2)).toThrow('falta a migração da versão 1 para 2');
  });

  it('falha com save de versão mais nova que o jogo', () => {
    expect(() => migrarSave({ versao: 5 }, {}, 2)).toThrow(ErroSave);
  });

  it('falha com save sem versão ou que não é objeto', () => {
    expect(() => migrarSave({ nome: 'a' }, {}, 1)).toThrow(ErroSave);
    expect(() => migrarSave('texto', {}, 1)).toThrow(ErroSave);
    expect(() => migrarSave(null, {}, 1)).toThrow(ErroSave);
    expect(() => migrarSave([], {}, 1)).toThrow(ErroSave);
  });
});
