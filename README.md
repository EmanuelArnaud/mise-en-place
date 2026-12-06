# TÍTULO DO JOGO

Jogo de gestão de estabelecimento alimentício (restaurante). Este repositório está na **Fase 2 (Dia de serviço)** do plano de construção do MVP: roda no navegador do computador, com a migração para o celular prevista desde já.

**Critério de saída da Fase 2:** um dia completo jogável do início ao fim, nas duas funções (cozinha e salão).

## Como rodar

Requer Node 20.19 ou mais novo.

```bash
npm install          # na primeira vez; faça commit do package-lock.json gerado
npm run dev          # servidor local com recarga automática
npm test             # testes unitários (Vitest)
npm run typecheck    # confere os tipos
npm run build        # gera dist/ (confere os tipos antes)
npm run test:e2e     # testes no navegador (Playwright); os dias completos levam cerca de 1 minuto cada
                     # na primeira vez: npx playwright install chromium
```

Dica para testar sem esperar: abra o jogo com `?velocidade=10` no endereço (aceita de 1 a 20) para o relógio do dia andar mais rápido.

## O que dá para fazer

- **Construir** (botão ou tecla B): escolha um item, passe o mouse na sala (verde cabe, vermelho não) e clique para comprar e colocar. R gira; Esc ou o botão direito cancela; clique num item colocado para mover, girar ou remover (devolve o custo). As duas células da porta ficam sempre livres.
- **Planejar o dia** (botão ou tecla D): escolha sua função (cozinha ou salão), **3 menus** entre os 15, compre porções de ingredientes (5 ou 10 por vez) e confira os requisitos: um fogão, uma bancada ou balcão, uma mesa com cadeira ao lado e ao menos 1 porção. O botão "Começar o dia" fica sempre à vista no pé do painel.
- **Dia de serviço:** pré-preparo, serviço e fechamento. Você faz uma função clicando nos locais, e o personagem anda até lá; um **ajudante automático** faz a outra função, sem errar.
  - **Cozinha:** no pré-preparo, clique nas bancadas e no fogão para prepará-los. No serviço, clique na bancada ou no fogão destacados para cozinhar cada etapa do pedido.
  - **Salão:** clique nos clientes que pedem (!), nas bandejas prontas na cozinha e nos que querem pagar ($). O personagem leva uma bandeja por vez.
  - As células onde há algo para fazer ficam destacadas, e a lista de pedidos mostra o andamento.
- **Jogar:** explorar a sala; clicar numa célula leva o personagem até ela.
- Dinheiro, sala, função, menus, estoque e número do dia são salvos sozinhos.

## Regras provisórias do dia (para revisar e balancear)

Tudo está em `SERVICO` e `ENTRADA`, em `src/config/jogo.ts`, e os preços e custos estão em `public/dados/menus.json`.

- **Tempo:** pré-preparo de até 60 s (o serviço abre sozinho quando todas as estações estão preparadas, ou no botão "Abrir agora"); serviço de 300 s de chegadas, mais até 60 s para terminar quem ficou. O **fechamento** é a tela de resumo do dia; organizar a sala ainda não existe.
- **Clientes:** chegam a cada 10 a 18 s (cerca de 21 por dia), escolhem ao acaso um dos 3 menus e sentam numa cadeira ou banco ao lado de uma mesa. Sem lugar, vão embora. Comem por 18 s.
- **Paciência:** 40 s para fazer o pedido, 70 s para receber a comida, 30 s para pagar. Quem perde a paciência vai embora sem pagar e o pedido é cancelado (a porção se perde).
- **Cozinha:** cada pedido tem 3 etapas em sequência: entrada (bancada ou balcão, 5 s), prato (fogão, 9 s) e sobremesa (bancada ou balcão, 5 s). Preparar uma estação leva 3 s; uma estação não preparada cozinha 1,5 vez mais devagar.
- **Ajudante:** um por função, na mesma velocidade do jogador. Escolhe a tarefa pela prioridade (entregar, buscar, cobrar, anotar pedido) e pela distância. Não tem qualidade nem erros, como no documento do plano.
- **Economia:** cada menu custa 60 para o cliente e 24 por porção de ingredientes. O estoque que sobra continua para o dia seguinte. Esses números são só para o jogo funcionar: um dia atende cerca de 20 clientes e rende cerca de 1200, o que é muito mais do que o dinheiro inicial e os custos dos móveis.
- **Ainda sem efeito:** o tema dos menus, a harmonia do ambiente e as avaliações entram na Fase 3; o personagem do jogador é o mesmo boneco desenhado em código nas duas funções.

## Estrutura

```
public/dados/                 dados do jogo em JSON (temas, menus com preço e custo, categorias, itens com função e os conjuntos das próximas fases)
public/assets/kenney/         sprites do Kenney Furniture Kit (CC0), com a licença
src/config/jogo.ts            constantes: tela, grade, sala, entrada, economia e regras do dia
src/core/                     tela (enquadramento 16:9), grade isométrica e busca de caminho
src/dados/                    esquemas (Zod), referências entre arquivos e carga dos JSON
src/jogo/                     sala, partida (dinheiro, construção, menus, estoque), layout (assentos e estações),
                              planejamento (requisitos para abrir) e servico (simulação do dia, sem Phaser)
src/save/                     save versionado (versão 3): esquema, migrações, IndexedDB e gerenciador
src/app/                      inicialização (dados + save + partida) e publicação do estado no HTML
src/cenas/CenaSalao.ts        cena do Phaser: sala, personagens, clientes e entrada
src/ui/                       interface em HTML sobre o canvas: construção e dia de serviço
tests/ e e2e/                 testes unitários e testes no navegador
```

## Decisões que o código já segue

- **Tela horizontal, base 1280×720 (16:9)**, entrada só por ponteiro, grade com a proporção dos sprites do Kenney (cerca de 1,4:1; ver `src/config/jogo.ts`), célula de 0,9 m e sala fixa de 10×8 células (provisório).
- **A simulação do dia não depende do Phaser** (`src/jogo/servico.ts`): a cena só desenha o que ela calcula, e os testes jogam dias inteiros em segundos, nas duas funções, com várias sementes de sorteio.
- **O que cada móvel faz no dia** vem dos dados (`funcao` em `itens.json`): mesa e assento (onde o cliente senta), preparo (bancada e balcão) e fogão.
- **Save versão 3** (dia, função, menus e estoque). Os saves das versões 1 e 2 são migrados sozinhos. Itens do save que não cabem mais (removidos dos dados ou na porta) são descartados com reembolso.
- **Tudo orientado a dados:** para criar um novo conjunto, um esquema e uma linha em `CONJUNTOS` (`src/dados/esquemas.ts`) e um arquivo em `public/dados/`.
- **Arte provisória:** Furniture Kit do Kenney (CC0); personagens desenhados em código.

## Publicar no GitHub Pages

1. Envie o código para a branch `main` do repositório, com o `package-lock.json`.
2. Em **Settings → Pages → Build and deployment → Source**, escolha **GitHub Actions**.
3. O workflow `.github/workflows/publicar.yml` roda os testes, confere os tipos, gera o build com o caminho do repositório e publica.

## Estado da verificação

Rodado no ambiente de desenvolvimento (Node 22, Phaser 4.2.1, Vite 7.3.8, Vitest 3.2.7, TypeScript 6.0.3):

- `npm run typecheck` e `npm run build` passam; os 126 testes unitários passam (grade, caminho, sala, partida, planejamento, migração do save e a simulação do dia).
- Os 11 testes no navegador passam no Chromium, incluindo **um dia completo em cada função, jogado só com cliques nas células destacadas**, o fechamento, a persistência do dia seguinte e o bloqueio de abrir sem os requisitos.
- Nas simulações com várias sementes, o dia fecha sem clientes presos, o dinheiro bate com as vendas e todo cliente termina atendido ou perdido.
- O visual foi conferido por capturas de tela do planejamento, do serviço e do resumo.

**Ainda não verificado: a fluidez numa GPU real.** O Chromium do ambiente renderiza por software (cerca de 13 quadros por segundo, limite do ambiente). Para medir no seu computador, abra o jogo no Chrome, aperte F12, abra o menu de três pontos, More tools, Rendering, e marque **Frame Rendering Stats**. O ritmo do dia, as regras acima e o balanceamento dependem de jogar de verdade. No celular, nada foi testado. O workflow no GitHub não foi rodado para esta versão, e os testes no navegador usaram o Playwright 1.63, porque o Chromium do ambiente era dessa versão.
