import Phaser from 'phaser';
import { publicarErro, publicarEstado } from './app/estado';
import { iniciar } from './app/iniciar';
import { CenaSalao } from './cenas/CenaSalao';
import { calcularTamanhoDoCanvas } from './core/tela';

async function principal(): Promise<void> {
  try {
    const contexto = await iniciar({ baseUrl: import.meta.env.BASE_URL });
    publicarEstado(document, contexto);

    const medir = () => calcularTamanhoDoCanvas({ largura: window.innerWidth, altura: window.innerHeight }, window.devicePixelRatio);
    const inicial = medir();

    const jogo = new Phaser.Game({
      type: Phaser.AUTO,
      parent: 'jogo',
      backgroundColor: '#1b1b1f',
      // O canvas tem pixels reais da tela (densidade 2× em retina e celulares) e o zoom o devolve ao
      // tamanho da janela; a cena enquadra a área segura 16:9 dentro dele.
      scale: { mode: Phaser.Scale.NONE, width: inicial.largura, height: inicial.altura, zoom: inicial.zoom },
      scene: [CenaSalao],
      callbacks: {
        preBoot: (instancia: Phaser.Game) => {
          instancia.registry.set('contexto', contexto);
        },
      },
    });

    // Ao redimensionar (ou ao mudar o zoom do navegador, que muda a densidade), o canvas acompanha a janela.
    window.addEventListener('resize', () => {
      const tamanho = medir();
      // A ordem importa: o zoom aplica o estilo CSS usando o tamanho do jogo, que precisa já ser o novo.
      jogo.scale.resize(tamanho.largura, tamanho.altura);
      jogo.scale.setZoom(tamanho.zoom);
    });
  } catch (erro) {
    publicarErro(document, erro);
  }
}

void principal();
