/** Armazenamento chave-valor assíncrono, com texto como valor. */
export interface Armazenamento {
  /** false quando os dados somem ao recarregar a página. */
  readonly persistente: boolean;
  ler(chave: string): Promise<string | undefined>;
  gravar(chave: string, valor: string): Promise<void>;
}

export class ArmazenamentoEmMemoria implements Armazenamento {
  readonly persistente = false;
  private readonly dados = new Map<string, string>();

  async ler(chave: string): Promise<string | undefined> {
    return this.dados.get(chave);
  }

  async gravar(chave: string, valor: string): Promise<void> {
    this.dados.set(chave, valor);
  }
}

const LOJA = 'chave-valor';
const VERSAO_BANCO = 1; // versão da estrutura do IndexedDB, não do save

export class ArmazenamentoIndexedDB implements Armazenamento {
  readonly persistente = true;
  private banco?: Promise<IDBDatabase>;

  constructor(
    private readonly nomeBanco: string,
    private readonly fabrica: IDBFactory = indexedDB,
  ) {}

  /** Abre o banco (e o cria na primeira vez). Rejeita se o navegador bloquear o IndexedDB. */
  abrir(): Promise<IDBDatabase> {
    this.banco ??= new Promise<IDBDatabase>((resolve, reject) => {
      const pedido = this.fabrica.open(this.nomeBanco, VERSAO_BANCO);
      pedido.onupgradeneeded = () => {
        pedido.result.createObjectStore(LOJA);
      };
      pedido.onsuccess = () => resolve(pedido.result);
      pedido.onerror = () => reject(pedido.error ?? new Error('falha ao abrir o IndexedDB'));
      pedido.onblocked = () => reject(new Error('o IndexedDB está bloqueado por outra aba'));
    });
    return this.banco;
  }

  async ler(chave: string): Promise<string | undefined> {
    const banco = await this.abrir();
    return new Promise<string | undefined>((resolve, reject) => {
      const pedido = banco.transaction(LOJA, 'readonly').objectStore(LOJA).get(chave);
      pedido.onsuccess = () => resolve(typeof pedido.result === 'string' ? pedido.result : undefined);
      pedido.onerror = () => reject(pedido.error ?? new Error('falha ao ler do IndexedDB'));
    });
  }

  async gravar(chave: string, valor: string): Promise<void> {
    const banco = await this.abrir();
    return new Promise<void>((resolve, reject) => {
      const transacao = banco.transaction(LOJA, 'readwrite');
      transacao.objectStore(LOJA).put(valor, chave);
      transacao.oncomplete = () => resolve();
      transacao.onerror = () => reject(transacao.error ?? new Error('falha ao gravar no IndexedDB'));
      transacao.onabort = () => reject(transacao.error ?? new Error('gravação cancelada'));
    });
  }
}

/** Usa IndexedDB quando possível; senão cai para memória (ex.: navegação privada restrita). */
export async function criarArmazenamento(nomeBanco: string): Promise<Armazenamento> {
  try {
    if (typeof indexedDB === 'undefined') return new ArmazenamentoEmMemoria();
    const armazenamento = new ArmazenamentoIndexedDB(nomeBanco);
    await armazenamento.abrir();
    return armazenamento;
  } catch {
    return new ArmazenamentoEmMemoria();
  }
}
