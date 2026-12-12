# Changelog

Todas as mudanças relevantes deste projeto ficam registradas aqui.
O formato segue o [Keep a Changelog](https://keepachangelog.com/pt-BR/1.1.0/) e as versões seguem as fases do [Roteiro](README.md#roteiro).

## [Não lançado] - F5b · Site pelo painel

### Adicionado
- Tela **Site da loja**: pausar e reabrir a loja (com mensagem), aviso do topo com data para acabar, endereço, e-mail, "sobre a loja" e WhatsApp, atacado mínimo e acréscimo do cartão pelo site, depoimentos (adicionar, esconder) e modo demonstração.
- API `GET/PATCH /api/site` e `POST/PATCH /api/depoimentos`, com Zod, auditoria (`configuracao.alterou`, `depoimento.criou`, `depoimento.alterou`) e desfazer.
- Faixa no Início quando a loja está pausada no site.
- Testes da tela Site conferidos pelo catálogo que vai ao site (`tests/site.test.ts`, 64 testes no total).

### Regras
- A demonstração só desliga com um endereço real (sem "exemplo"); os depoimentos de exemplo não podem ser editados, só escondidos.

## [0.4.0] - 2026-12-12 - F5 · Painel → site

### Adicionado
- `GET /interno/catalogo` e `GET /interno/frete`, antes do login do Access, só com o `INTEGRACAO_TOKEN` (comparação em tempo constante; sem o segredo, 503). Formatos do contrato do site (`docs/painel.md` do site).
- `src/worker/frete.ts`: frete por bairro no formato do `frete.json`, texto da regra e cálculo pela regra (para recalcular os bairros quando a regra mudar, fase F5c). Teste: recalcular os 89 bairros dá os valores aprovados.
- Testes das rotas internas com os mesmos filtros do Worker do site (`tests/interno.test.ts`) e do frete (`tests/frete.test.ts`).
- Teste de aceite da ligação feito localmente com o Worker do site: os 6 itens aprovados (`docs/integracao.md`).

### Alterado
- Bairros do frete em ordem alfabética do português (no `frete.json` do site, "Águas Lindas" ficava no fim).

## [0.3.0] - 2026-12-12 - F1 · Produtos e estoque

### Adicionado
- Importação do catálogo do site (`scripts/importar-catalogo-site.mjs` → `migrations/0005`): 26 produtos, 9 categorias, fotos e tamanhos, com estoque "não contado" e custo em branco.
- Tabelas `categorias` e `depoimentos`; colunas `produtos.ordem`, `produtos.nota`, `variacoes.ordem` e `auditoria.desfeito_em` (`migrations/0004`); configuração `site`.
- Montagem do catálogo no formato do contrato do site (`src/worker/catalogo.ts`), testada para nascer idêntica ao `produtos.js` do site e passar no filtro do site. Ainda não exposta: a rota `/interno/catalogo` chega na F5.
- API de produtos, categorias, tamanhos e estoque (contagem, entrada, ajuste com motivo), com validação Zod, auditoria de antes e depois e desfazer da última mudança.
- Telas Estoque (resumo, filtros, − / + por tamanho), Produtos (busca, filtro, selo "no site"), Produto (dados do site, tamanhos e estoque, fotos, histórico, tirar do site), Novo produto e Categorias.
- Aviso de "Salvo" / "Não foi salvo" com o botão Desfazer.
- Testes da API contra um banco SQLite em memória com todas as migrations (`tests/ajuda/d1-local.mjs`).

## [0.2.0] - 2026-12-02

### Adicionado
- Deploy direto (`npm run deploy:direto`), com os arquivos do app embutidos no Worker (`wrangler.direto.jsonc`), para publicar sem o Workers Builds.

### Alterado
- Login ligado à equipe `santanafit.cloudflareaccess.com` e à aplicação "Santana Fit · Painel" do Access (`ACCESS_EQUIPE` e `ACCESS_AUD`).
- `workers_dev` explícito nas duas configurações; sem URLs de teste no deploy direto.

## [0.1.0] - 2026-12-02 - F0 · Base

### Adicionado
- Worker do painel em TypeScript com Hono e Zod, servindo a API (`/api/eu`, `/api/meses`, `/api/resumo`) e o app.
- Login em duas camadas: Cloudflare Access na frente e conferência do JWT do Access (assinatura, equipe e aplicação) mais a tabela `usuarios` no próprio Worker. Sem configuração, o painel recusa tudo.
- Banco D1 com migrations: esquema completo (produtos, variações, movimentos de estoque, clientes, pedidos, itens, pagamentos, entregas, despesas, trocas, promoções, configurações, eventos de integração e auditoria), dados públicos da loja e os 89 bairros atendidos com distância e frete.
- Tela Início no layout do protótipo: frase-resumo do mês, seletor de mês, atalhos e os seis números (vendido, recebido, a receber, despesas, resultado e entregas pendentes), com comparação com o mês anterior e estados vazios.
- Visual da marca (preto, dourado champanhe e off-white; Cormorant Garamond e Montserrat), tema claro e escuro, menu lateral no computador e barra inferior no celular.
- App instalável (PWA) com ícone preto e "S" dourado.
- Telas futuras mostram em que fase chegam e o que vão fazer.
- Testes (Vitest) das datas no fuso de Belém, do dinheiro, da frase do mês e de todos os casos de login recusado.
- Dados de exemplo só para o banco local (`npm run db:exemplo`).
- Documentação: README de vitrine, configuração da Cloudflare e backup (`docs/cloudflare.md`), contrato de integração com o site (`docs/integracao.md`) e decisões (`docs/decisoes.md`).
- Modelo Spark Admin (ThemeWagon) em `modelo/`, só como referência de layout.
