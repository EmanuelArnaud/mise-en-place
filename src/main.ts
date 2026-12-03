import Phaser from 'phaser';
import { publicarErro, publicarEstado } from './app/estado';
import { iniciar } from './app/iniciar';
import { CenaFundacao } from './cenas/CenaFundacao';

async function principal(): Promise<void> {
  try {
    const contexto = await iniciar({ baseUrl: import.meta.env.BASE_URL });
    publicarEstado(document, contexto);

    new Phaser.Game({
      type: Phaser.AUTO,
      parent: 'jogo',
      backgroundColor: '#1b1b1f',
      // RESIZE: o canvas ocupa a janela inteira; a cena enquadra a área segura 16:9.
      scale: { mode: Phaser.Scale.RESIZE, width: '100%', height: '100%' },
      scene: [CenaFundacao],
      callbacks: {
        preBoot: (jogo: Phaser.Game) => {
          jogo.registry.set('contexto', contexto);
        },
      },
    });
  } catch (erro) {
    publicarErro(document, erro);
  }
}

void principal();
