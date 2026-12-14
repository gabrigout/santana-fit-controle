# Changelog

Todas as mudanças relevantes deste projeto ficam registradas aqui.
O formato segue o [Keep a Changelog](https://keepachangelog.com/pt-BR/1.1.0/) e as versões seguem as fases do [Roteiro](README.md#roteiro).

## [Não lançado] - F6b · Trocas e devoluções

### Adicionado
- No pedido pago, o botão **Troca ou devolução**: escolhe as peças que voltam (até o que foi vendido), o tipo (devolver, trocar ou crédito na loja), o motivo e, na troca, a peça nova. A tela já mostra a diferença: "A cliente paga R$ 15,00", "Sobram R$ 10,00 para a cliente" ou "Devolver R$ 50,00".
- O estoque se ajusta sozinho pelos movimentos (`troca` e `devolucao`). Peça com defeito pode ficar de fora da prateleira.
- Nada se apaga: o pedido continua como foi vendido e a troca aparece num cartão "Trocas e devoluções" no pedido, com auditoria (`troca.criou`).
- Relatórios ganha o bloco **Trocas e devoluções** do mês (devolvido, crédito e diferença das trocas).
- `GET/POST /api/pedidos/:id/trocas` e `GET /api/trocas?mes=`. 10 testes novos (187 no total).
- Fica de fora: desfazer pela auditoria (para corrigir, registre outra troca) e abater o crédito numa venda futura.

## [Não lançado] - Estoque fictício

### Adicionado
- `scripts/estoque-ficticio.mjs` gera `scripts/estoque-ficticio.sql`: os 13 produtos de exemplo do site com estoque de exemplo (18 variações, 101 peças, ids `exemplo-...`, movimentos "Estoque de exemplo"). Custo fica em branco. Aplicado na produção a pedido da dona, para o painel e o site terem o que mostrar.

## [Não lançado] - M1 · Mapa de vendas

### Adicionado
- **Mapa de vendas** deixa de ser "em breve": cada bairro da Grande Belém é um ponto na posição real, colorido pela faixa de frete e com tamanho pelas entregas do mês. Filtro por região, escolha do mês, cartão de detalhe, marcador da loja e tabela alternativa ("Ver em tabela").
- `GET /api/mapa?mes=AAAA-MM`: só entregas válidas do mês, agrupadas por bairro, sem nenhum dado de cliente.
- Não precisa de R2 nem de servidor de mapa: usa a latitude e longitude dos bairros que já estão no banco.
- 9 testes novos (177 no total).
- Fica de fora: a rota do dia para o motoboy.

## [Não lançado] - F6a · Relatórios

### Adicionado
- **Relatórios** deixa de ser "em breve": vendas e ticket médio do mês, mais vendidos (top 10), formas de pagamento, origem das vendas e pedidos por bairro.
- **Produtos parados**: sem venda há 30, 60 ou 90 dias, com peça em estoque ou ainda sem contagem. Produto recém-cadastrado só vira "parado" depois do prazo.
- **Exportar CSV** de vendas e de despesas do mês (`/api/relatorios/vendas.csv`, `/api/relatorios/despesas.csv`): separador `;`, vírgula decimal, BOM UTF-8, texto que começa com `=`, `+`, `-` ou `@` recebe aspa para o Excel não ler como fórmula. O CSV de vendas não leva nome, WhatsApp nem endereço de cliente.
- 9 testes novos (168 no total).

## [0.9.0] - F5c · Frete, equipe e promoções

### Adicionado
- **Configurações** deixa de ser "em breve": atalhos para Frete, Equipe, Site da loja e taxas da maquininha.
- **Frete**: editar o preço de cada bairro (ou deixar "a combinar", ou tirar das entregas), com busca e filtro por região. O site lê pelo `/interno/frete`, que não mudou de formato.
- **Regra do frete** editável (grátis até X m, 1º km, faixas por km, regiões "a combinar") com opção de recalcular todos os bairros. O texto da regra que a cliente lê no site é refeito sozinho.
- **Equipe**: adicionar pessoa (nome, e-mail, perfil), tirar e devolver o acesso. Não deixa a pessoa tirar o próprio acesso.
- Tudo auditado (`frete.regra`, `bairro.alterou`, `equipe.criou`, `equipe.alterou`) e com "Desfazer". Desfazer a regra recusa se algum bairro foi mexido depois.
- **Promoções** (`/configuracoes/promocoes`): criar, pausar e acompanhar (No ar, Agendada, Encerrada, Pausada). Porcentagem, valor em reais ou frete grátis; loja toda, produto, categoria, bairro ou região; dias de início e fim inclusos. Com auditoria e "Desfazer" (desfazer a criação pausa, não apaga).
- **Lançar venda** sugere a promoção que vale ("Aplicar" preenche o desconto e zera o frete se for frete grátis). Vale só a que mais desconta; frete grátis vale junto.
- **`/interno/catalogo`** ganha o campo opcional `promocoes` (só as no ar hoje). Sem promoção, o campo some e o catálogo fica igual ao de antes. O site ainda não usa o campo.
- 23 testes novos no total desta fase (159 no painel).

## [0.8.0] - F4 · Pedidos do site

### Adicionado
- **`POST /interno/eventos`**: o site avisa cada passo do pedido (`pedido.criado`, `pedido.pago`, `pedido.estornado`, `pedido.cancelado`), só com o `INTEGRACAO_TOKEN`. Formato conferido campo a campo (Zod); 400 para evento fora do formato, 409 para número de pedido que não é do site, 500 para "mande de novo".
- Pedido do site **só vira venda depois de pago**: estoque baixa na confirmação (só nos tamanhos contados), com taxa do dia, método, parcelas, `transaction_nsu` e comprovante em `pagamentos` (canal `infinitepay`). Acréscimo do cartão vira `acrescimo_centavos`.
- **Estorno e cancelamento** devolvem ao estoque o que tinha baixado. Pagamento que chega depois de um cancelamento reabre o pedido como pago.
- **Idempotência e concorrência**: cada evento fica em `eventos_integracao`; evento repetido responde "repetido". O 1º comando do batch grava o evento só se o pedido ainda está como foi lido; se outra chamada mexeu no meio, tudo é desfeito e a leitura recomeça. Dois "pago" ao mesmo tempo baixam o estoque uma vez só.
- "Pago" sem "criado" cria o pedido já pago; "criado" atrasado é ignorado.
- Cliente do site achada pelo WhatsApp (ou cadastrada), bairro pela tabela de frete, produto e tamanho pelo id e pelo texto do site. Produto que o painel não conhece entra pelo nome, sem mexer no estoque.
- **Não concluídos**: aba em Pedidos e aviso no Início para os pedidos do site sem pagamento ("Pagando agora" na 1ª hora, depois "Não pagou"), com "Chamar no WhatsApp" (mensagem pronta), "Pagou por fora" (baixa o estoque) e "Desistiu".
- Detalhe do pedido mostra "Pix no site", parcelas, comprovante, taxa paga e o histórico do site (usuário `site`).
- Eventos curtos: `pago`, `estornado` e `cancelado` podem vir só com o número do pedido e o pagamento (o site não guarda o pedido). Se o painel ainda não tem o pedido, responde 404 para o site mandar o `criado` antes.
- 25 testes novos (136 no total), incluindo os dois "pago" simultâneos.

### Mudado
- Pedido do site esperando pagamento não conta em vendas, lucro, "falta receber", clientes, entregas nem pedidos em andamento.

## [0.7.0] - 2026-12-12 - F3 · Despesas e financeiro

### Adicionado
- **Despesas**: lançar em poucos toques (valor, categoria, o que foi, fornecedor, data), **contas a pagar** com vencimento ("atrasada", "vence hoje"), "Marcar como paga" com desfazer e cancelar sem apagar.
- **Compra de mercadoria com entrada no estoque**: escolher produto, tamanho e quantidade; vira movimento de entrada ligado à despesa. Desfazer na hora tira as peças (se o estoque não mudou no meio).
- **Taxas da maquininha** por forma de pagamento (Pix, dinheiro, débito, crédito), editadas no Financeiro. Começam sem valor: nada inventado. Cada venda nova guarda a taxa do dia em `pedidos.taxa_pagamento_centavos` e no pagamento (bruto, taxa e líquido).
- **Financeiro**: lucro bruto (vendas − custo das peças − taxas − motoboy), lucro do mês (lucro bruto − despesas da loja), sobra no caixa, contas a pagar, compras de mercadoria, o mês linha a linha comparado ao anterior, despesas por categoria e taxas por forma de pagamento. Avisos quando falta taxa, custo de peça ou valor do motoboy.
- **Início**: cartão de lucro bruto (com margem e "peças sem custo"), "Recebido" junta o que falta receber, e os três gráficos chegam: vendas e despesas por dia, mais vendidos (6) e como as clientes pagaram.
- Gráficos em SVG próprio, sem biblioteca: legenda, dica ao tocar (ou com as setas do teclado), "Ver em tabela" e cores validadas para daltonismo e contraste nos temas claro e escuro.
- Migration `0006_financeiro.sql` (taxas vazias, índice de contas a pagar, `movimentos_estoque.despesa_id`).
- API: `GET/POST /api/despesas`, `PATCH /api/despesas/:id`, `POST /api/despesas/:id/cancelar`, `GET/PUT /api/financeiro/taxas`, `GET /api/financeiro?mes=`. Auditoria `despesa.criou|alterou|cancelou` e `taxas.alterou`, todas com desfazer.
- 23 testes novos (111 no total).

### Mudado
- O menu ganha **Financeiro** e **Despesas**. O mapa de vendas passa a ser a fase M1 (precisa do R2) e as Configurações ficam para a F5c.

## [0.6.0] - 2026-12-12 - F2 · Vendas, pedidos e clientes

### Adicionado
- **Lançar venda**: busca de produto, tamanho, quantidade, atacado automático, preço mudado à mão com motivo, desconto, Pix/dinheiro/crédito (+10%)/débito (+5%), "já recebi", levou agora / vai retirar / entrega com frete pelo bairro (ou valor combinado), origem (loja, WhatsApp, Instagram), cliente nova ou existente (busca por nome ou WhatsApp), data e observação. Prévia ao vivo e barra de salvar sempre à mão.
- Regra da venda única (`src/compartilhado/venda.ts`) para a prévia do app e a conferência do servidor; o navegador nunca define o preço.
- Aviso "Só tem N" quando a venda passa do estoque registrado, com "Vender assim mesmo". Tamanhos ainda não contados vendem sem mexer no estoque.
- **Pedidos**: em andamento (de qualquer mês) ou todos do mês, filtro por origem, próximos passos ("Saiu para entrega", "Marcar entregue", "Cliente retirou"), "Recebi o pagamento" com desfazer, WhatsApp da cliente com mensagem pronta, detalhe com itens, totais e histórico, cancelar com motivo (devolve ao estoque; pago vira estornado) e **romaneio** para imprimir.
- **Entregas do dia** por região e bairro, link do mapa, custo do motoboy por entrega e frete cobrado × custo.
- **Clientes**: busca, histórico, total gasto, última compra, atacado, sumidas há 60 dias, edição e aniversário opcional.
- **Lançamentos do mês** (vendas e despesas) e pedidos em andamento de verdade no Início.
- Número do pedido manual no formato do site (`SF-AAAAMMDD-xxxxxxxx`) com a data de Belém.
- 24 testes novos (88 no total).

## [0.5.0] - 2026-12-12 - F5b · Site pelo painel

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
