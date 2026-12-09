# TÍTULO DO JOGO

Jogo de gestão de estabelecimento alimentício (restaurante). Este repositório está na **Fase 1 (Salão e personagem)** do plano de construção do MVP: roda no navegador do computador, com a migração para o celular prevista desde já.

**Critério de saída da Fase 1:** montar uma sala e mover o personagem por ela, de forma fluida no navegador do computador, usando só cliques.

## Como rodar

Requer Node 20.19 ou mais novo.

```bash
npm install          # na primeira vez; faça commit do package-lock.json gerado
npm run dev          # servidor local com recarga automática
npm test             # testes unitários (Vitest)
npm run typecheck    # confere os tipos
npm run build        # gera dist/ (confere os tipos antes)
npm run test:e2e     # testes no navegador (Playwright)
                     # na primeira vez: npx playwright install chromium
```

## O que dá para fazer

- **Modo Jogar:** clique numa célula e o personagem anda até ela, em 8 direções e contornando os móveis. Clicar num móvel leva o personagem até uma célula ao lado dele.
- **Modo Construir** (botão ou tecla B): escolha um item no catálogo e passe o mouse na sala (verde cabe, vermelho não cabe). Clique para comprar e colocar. A tecla R gira o item; Esc ou o botão direito cancela. Clique num item colocado para selecioná-lo: **Mover** (de graça), **Girar** ou **Remover** (devolve o custo).
- Dinheiro e sala são salvos sozinhos no navegador. Não dá para construir em cima do personagem.

## Estrutura

```
public/dados/                 dados do jogo em JSON (temas, menus, categorias, itens e os conjuntos que entram nas próximas fases)
public/assets/kenney/         sprites do Kenney Furniture Kit (CC0), com a licença
src/config/jogo.ts            constantes: tela base 1280×720, grade, sala, economia, velocidade
src/core/                     tela (enquadramento 16:9), grade isométrica e busca de caminho
src/dados/                    esquemas (Zod), referências entre arquivos e carga dos JSON
src/jogo/                     sala (ocupação das células) e partida (dinheiro, comprar, mover, girar, remover)
src/save/                     save versionado: esquema, migrações, IndexedDB e gerenciador
src/app/                      inicialização (dados + save + partida) e publicação do estado no HTML
src/cenas/CenaSalao.ts        cena do Phaser: piso, paredes, itens, personagem e entrada
src/ui/painel.ts              interface em HTML sobre o canvas (dinheiro, modos e catálogo)
tests/ e e2e/                 testes unitários e testes no navegador
```

## Decisões que o código já segue

- **Tela horizontal, base 1280×720 (16:9).** O canvas ocupa a janela inteira; o jogável fica numa área segura 16:9 e o cenário se estende além dela. Entrada só por ponteiro (clique ou toque).
- **Grade com a proporção dos sprites do Kenney.** A câmera da arte é de cerca de 45°, então a célula é um losango de 104×74 px na arte original (cerca de 1,4:1), não 2:1. No jogo, os sprites ficam em escala 0,75 (célula de 78×55,5 px). Tudo está em `src/config/jogo.ts`; trocar a arte significa trocar essas constantes.
- **Uma célula tem 0,9 m.** O piso do pack tem 2×2 células; os móveis ocupam 1 célula, e as mesas, 2×1. A sala fixa tem 10×8 células. Esse tamanho é provisório.
- **Rotação em 4 ângulos**, na ordem SW, SE, NW, NE: o eixo longo do item alterna a cada giro, e as colunas e linhas ocupadas se trocam.
- **Sprites ancorados pelo centro do espaço ocupado.** Os sprites do Kenney vêm recortados, sem ponto de apoio; a âncora sai da largura do sprite (fórmula em `CenaSalao.ts`).
- **Economia provisória**, para ajustar no balanceamento: dinheiro inicial de 1000, custos de 25 a 260 e reembolso de 100% ao remover.
- **Save versão 2** (dinheiro e sala). O save da versão 1 é migrado sozinho. Itens que não existem mais nos dados são descartados com um aviso no console.
- **Tudo orientado a dados.** Para criar um novo conjunto: um esquema e uma linha em `CONJUNTOS` (`src/dados/esquemas.ts`) e um arquivo em `public/dados/`. A carga mostra na página qualquer problema nos arquivos.
- **Arte provisória.** Os sprites são do Furniture Kit, do Kenney, licença CC0 (citar o autor é opcional). O personagem é desenhado em código.

## Publicar no GitHub Pages

1. Envie o código para a branch `main` do repositório, com o `package-lock.json`.
2. Em **Settings → Pages → Build and deployment → Source**, escolha **GitHub Actions**.
3. O workflow `.github/workflows/publicar.yml` roda os testes, confere os tipos, gera o build com o caminho do repositório e publica. O endereço aparece no fim da execução.

Cloudflare Pages ou Netlify também servem: comando de build `npm run build`, pasta de saída `dist`.

## Estado da verificação

Rodado no ambiente de desenvolvimento (Node 22, Phaser 4.2.1, Vite 7.3.8, Vitest 3.2.7, TypeScript 6.0.3):

- `npm run typecheck` e `npm run build` passam; os 89 testes unitários passam (grade isométrica, busca de caminho, sala, economia da partida, migração do save, dados e catálogo).
- Os 12 testes no navegador passam no Chromium: carga dos dados e save; comprar, recusar por falta de dinheiro e por lugar ocupado; mover; remover com reembolso; a sala persistir ao recarregar; o personagem andar, contornar itens e parar ao lado do item clicado; não construir sobre o personagem.
- **Telas de alta densidade e janelas de outros tamanhos** (testadas na revisão da Fase 1): o canvas usa pixels reais da tela, até 2× (retina e celulares), e acompanha o redimensionamento da janela; o clique acerta a célula em todos os tamanhos testados; em janelas estreitas o painel de itens fica abaixo do HUD e não cobre os botões.
- O visual foi conferido por capturas de tela em 1280×720, com uma sala de 25 itens.
- O JavaScript do jogo gasta cerca de 1,4 ms por quadro durante o movimento.

**Ainda não verificado: a fluidez numa GPU real.** O Chromium do ambiente de desenvolvimento renderiza por software e chegou a 13 quadros por segundo, limite do ambiente (só um quadro cheio em WebGL já leva 30 ms lá). Para medir no seu computador, abra o jogo no Chrome, aperte F12, abra o menu de três pontos → More tools → Rendering e marque **Frame Rendering Stats**. No celular, ainda não foi testado. Também não rodou, para esta versão, o workflow no GitHub, e o teste no navegador usou o Playwright 1.63, porque o Chromium do ambiente era dessa versão.
