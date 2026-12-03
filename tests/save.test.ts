import { describe, expect, it } from 'vitest';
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
