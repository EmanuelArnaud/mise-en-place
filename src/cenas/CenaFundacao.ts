import Phaser from 'phaser';
import type { Contexto } from '../app/iniciar';
import { TELA_BASE } from '../config/jogo';
import { calcularEnquadramento } from '../core/tela';

const FONTE = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
const COR_DESTAQUE = 0xe8b04a;

/**
 * Cena de prova da Fase 0: mostra que os dados e o save foram carregados e
 * que a tela horizontal 1280×720 se adapta a qualquer janela. Será substituída
 * pelo salão na Fase 1.
 */
export class CenaFundacao extends Phaser.Scene {
  private marcador?: Phaser.GameObjects.Arc;
  private infoTela?: Phaser.GameObjects.Text;

  constructor() {
    super('CenaFundacao');
  }

  create(): void {
    const contexto = this.registry.get('contexto') as Contexto;
    const { largura, altura } = TELA_BASE;
    const cx = largura / 2;

    // Cenário que se estende além da área segura, e a própria área segura 16:9.
    this.add.rectangle(cx, altura / 2, largura * 3, altura * 3, 0x24262e);
    this.add.rectangle(cx, altura / 2, largura, altura, 0x2f3340).setStrokeStyle(4, COR_DESTAQUE);

    this.add
      .text(cx, 130, 'TÍTULO DO JOGO', { fontFamily: FONTE, fontSize: '72px', fontStyle: 'bold', color: '#ffffff' })
      .setOrigin(0.5);
    this.add
      .text(cx, 205, 'Fase 0 · Fundação', { fontFamily: FONTE, fontSize: '32px', color: '#e8b04a' })
      .setOrigin(0.5);

    const { dados, save, persistente } = contexto;
    this.add
      .text(
        cx,
        330,
        [
          `Dados: ${dados.temas.length} temas · ${dados.menus.length} menus · ${dados.categorias.length} categorias`,
          `Save: sessão nº ${save.sessoes} · ${persistente ? 'IndexedDB (persistente)' : 'memória (não persiste)'}`,
        ],
        { fontFamily: FONTE, fontSize: '30px', color: '#d9dce5', align: 'center', lineSpacing: 12 },
      )
      .setOrigin(0.5);

    this.infoTela = this.add
      .text(cx, 470, '', { fontFamily: FONTE, fontSize: '24px', color: '#9aa0b0' })
      .setOrigin(0.5);
    this.add
      .text(cx, 610, 'Clique ou toque para mover o marcador', { fontFamily: FONTE, fontSize: '24px', color: '#9aa0b0' })
      .setOrigin(0.5);
    this.marcador = this.add.circle(cx, 540, 18, COR_DESTAQUE);

    // Entrada só por ponteiro (mouse ou toque), como no celular.
    this.input.on('pointerdown', (ponteiro: Phaser.Input.Pointer) => {
      this.marcador?.setPosition(ponteiro.worldX, ponteiro.worldY);
    });

    this.aplicarTela();
    this.scale.on('resize', this.aplicarTela, this);
    this.events.once('shutdown', () => {
      this.scale.off('resize', this.aplicarTela, this);
    });
  }

  private aplicarTela(): void {
    const enquadramento = calcularEnquadramento({ largura: this.scale.width, altura: this.scale.height });
    const camera = this.cameras.main;
    camera.setZoom(enquadramento.zoom);
    camera.centerOn(enquadramento.centroX, enquadramento.centroY);
    this.infoTela?.setText(
      `Tela ${Math.round(this.scale.width)}×${Math.round(this.scale.height)} · zoom ${enquadramento.zoom.toFixed(2)}`,
    );
  }
}
