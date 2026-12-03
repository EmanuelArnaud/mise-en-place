# TÍTULO DO JOGO

Jogo de gestão de estabelecimento alimentício (restaurante). Este repositório está na **Fase 0 (Fundação)** do plano de construção do MVP: roda no navegador do computador, com a migração para o celular prevista desde já.

**Critério de saída da Fase 0:** uma página publicada que carrega os dados e salva localmente.

## Como rodar

Requer Node 20.19 ou mais novo.

```bash
npm install          # na primeira vez; faça commit do package-lock.json gerado
npm run dev          # servidor local com recarga automática
npm test             # testes unitários (Vitest)
npm run typecheck    # confere os tipos
npm run build        # gera dist/ (confere os tipos antes)
npm run test:e2e     # teste de fumaça no navegador (Playwright)
                     # na primeira vez: npx playwright install chromium
```

## Estrutura

```
public/dados/        dados do jogo em JSON (temas, menus, categorias, atributos, subcategorias, itens)
src/config/          constantes (tela base 1280×720, versão do save)
src/core/tela.ts     enquadramento da área segura 16:9 em qualquer janela
src/dados/           esquemas (Zod), referências entre arquivos e carga dos JSON
src/save/            save versionado: esquema, migrações, IndexedDB e gerenciador
src/app/             inicialização (dados + save) e publicação do estado no HTML
src/cenas/           cenas do Phaser (por ora, só a CenaFundacao de prova)
tests/ e e2e/        testes unitários e teste de fumaça
```

## Decisões que o código já segue

- **Tela horizontal, base 1280×720 (16:9).** O canvas ocupa a janela inteira; tudo que é jogável fica numa área segura 16:9, e o cenário se estende além dela (`src/core/tela.ts`).
- **Entrada só por ponteiro** (clique ou toque), sem depender de hover nem de teclado.
- **Tudo orientado a dados.** Para criar um novo conjunto de dados: um esquema e uma linha em `CONJUNTOS` (`src/dados/esquemas.ts`) e um arquivo em `public/dados/`. A carga junta os problemas de todos os arquivos, confere ids únicos e referências entre eles e mostra o erro na página.
- **Conteúdo do MVP:** 5 temas × 3 menus (entrada, prato principal e sobremesa) vêm da planilha enviada. As bebidas são padrão e não entram nos dados. Os conjuntos `atributos`, `subcategorias` e `itens` já têm esquema, mas estão vazios até a Fase 1 e a Fase 3 definirem o conteúdo. Receitas e clientes ganham esquema quando a Fase 2 os definir.
- **Save versionado em IndexedDB**, com cópia do original em `save-corrompido` quando o save fica ilegível. Para mudar o formato: aumente `VERSAO_SAVE`, ajuste `SaveEsquema` e registre a migração em `MIGRACOES` (`src/save/esquema.ts`). Se o IndexedDB não estiver disponível, o save cai para a memória e a página avisa.

## Publicar no GitHub Pages

1. Crie um repositório no GitHub, envie este código para a branch `main` e inclua o `package-lock.json`.
2. Em **Settings → Pages → Build and deployment → Source**, escolha **GitHub Actions**.
3. O workflow `.github/workflows/publicar.yml` roda os testes, confere os tipos, gera o build com o caminho do repositório e publica. O endereço aparece no fim da execução.
4. Abra a página: o texto da cena deve mostrar 5 temas, 15 menus, 12 categorias e a sessão nº 1; recarregue e a sessão passa a 2. Isso fecha a Fase 0.

Cloudflare Pages ou Netlify também servem: comando de build `npm run build`, pasta de saída `dist`.

## Estado da verificação

Rodado no ambiente de desenvolvimento (Node 22, Phaser 4.2.1, Vite 7.3.8, Vitest 3.2.7, TypeScript 6.0.3):

- `npm run typecheck` e `npm run build` passam. O bundle tem cerca de 1,45 MB (387 kB comprimido), quase tudo Phaser.
- Os 34 testes unitários passam no Vitest, e o conjunto falha quando o código é quebrado de propósito.
- O teste de fumaça do Playwright passa no Chromium: dados carregados, canvas criado, sessão 1 e, ao recarregar, sessão 2.
- A cena foi vista em janelas de 1280×720, 2400×1080 e 844×390: a área segura 16:9 aparece inteira, o cenário se estende nas laterais e o clique move o marcador.
- O build com `VITE_BASE=/titulo-do-jogo/`, servido num subcaminho como no GitHub Pages, carrega os dados e salva.

Ainda não rodou: o workflow `publicar.yml` no GitHub, que precisa do seu repositório. O teste de fumaça rodou com Playwright 1.63 porque o Chromium disponível no ambiente era dessa versão; no seu computador, rode `npx playwright install chromium` antes de `npm run test:e2e`.
