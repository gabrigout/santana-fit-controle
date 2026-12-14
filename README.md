<div align="center">

<img src="public/logo.webp" alt="Logo Santana Fit" width="96">

# Santana Fit · Controle da loja

**Painel de gestão da Santana Fit: vendas, pedidos, estoque, entregas e caixa da loja, feito para usar no celular, no balcão.**<br>
Junta num lugar só as vendas do site, do WhatsApp, da loja física e do Instagram.

<sub>O painel é de uso interno e fica atrás de login. O site da loja está em [santana-fit-site](https://github.com/gabrigout/santana-fit-site).</sub>

![TypeScript](https://img.shields.io/badge/TypeScript-3178c6?logo=typescript&logoColor=white)
![Preact](https://img.shields.io/badge/Preact-673ab8?logo=preact&logoColor=white)
![Hono](https://img.shields.io/badge/Hono-e36002?logo=hono&logoColor=white)
![Cloudflare Workers](https://img.shields.io/badge/Cloudflare-Workers-f38020?logo=cloudflare&logoColor=white)
![Cloudflare D1](https://img.shields.io/badge/Cloudflare-D1-f38020?logo=cloudflare&logoColor=white)
![PWA](https://img.shields.io/badge/PWA-instalável-5a0fc8?logo=pwa&logoColor=white)
![Status](https://img.shields.io/badge/status-F6b%20·%20trocas%20e%20devolu%C3%A7%C3%B5es-c8a35a)

<img src="docs/prints/computador-inicio.webp" alt="Início do painel no computador, com o resumo do mês e os seis números (dados de exemplo)" width="100%">

<sub>Prints com dados de exemplo. Nenhum dado real de cliente aparece neste repositório.</sub>

</div>

## Sobre

A Santana Fit é uma loja de moda fitness feminina de Belém-PA que vende no varejo e no atacado, pelo site, pelo WhatsApp, pelo Instagram e na loja física. Até aqui, cada venda ficava num lugar diferente: no app da maquininha, na conversa do WhatsApp, num caderno.

Este painel é o lugar único da loja. A dona abre no celular e, em poucos segundos, sabe quanto vendeu, quanto recebeu, o que falta entregar e o que está acabando no estoque. Depois, o site passa a mandar os pedidos para cá sozinho e a ler daqui os produtos, os preços e o estoque.

É um trabalho real para uma cliente e faz parte do meu portfólio.

## Recursos

Trocas e devoluções (F6b): ![Registrar troca](docs/prints/celular-troca-form.webp) ![Troca registrada](docs/prints/celular-troca-registrada.webp)

Mapa de vendas (M1): ![Mapa no celular](docs/prints/celular-mapa.webp) ![Mapa no computador](docs/prints/computador-mapa.webp)

Relatórios (F6a):

- **Mais vendidos** do mês, **como as clientes pagam**, **de onde vêm as vendas** e **pedidos por bairro**, com barras e o mesmo mês escolhido no resto do painel. Nunca por pessoa (LGPD).
- **Produtos parados**: sem venda há 30, 60 ou 90 dias e com peça em estoque (ou ainda sem contagem), para a dona saber o que promover.
- **Baixar para planilha** (CSV): vendas e despesas do mês, com acentos certos no Excel, vírgula nos decimais e proteção contra fórmulas. Sem nome nem WhatsApp de cliente.

<img src="docs/prints/computador-relatorios.webp" alt="Tela Relatórios no computador, com mais vendidos, formas de pagamento, bairros e produtos parados (dados de exemplo)" width="100%">

Configurações (F5c):

- **Frete por bairro**: a dona muda o preço de qualquer bairro, deixa "a combinar" ou tira das entregas, e o checkout do site passa a usar o novo valor em até 1 minuto.
- **Regra do frete**: grátis até X metros, valor do 1º km e faixas por km. Ao salvar, o painel recalcula todos os bairros (se a dona quiser) e escreve o texto da regra que a cliente lê no site.
- **Equipe**: adicionar e tirar o acesso de quem usa o painel, sem mexer no banco. Ninguém tira o próprio acesso por engano.
- Tudo com auditoria e "Desfazer". Desfazer a regra só vale se nenhum bairro foi mexido depois.
- **Promoções**: porcentagem, valor em reais ou frete grátis, para a loja toda, um produto, uma categoria, um bairro ou uma região, com dia de início e de fim. Ao lançar uma venda no painel, a promoção que vale aparece como sugestão com um toque em "Aplicar". Vale só a que mais desconta; o frete grátis vale junto. O catálogo do site já leva as promoções no ar (campo novo `promocoes`, que some quando não há nenhuma); falta o site usá-las no checkout.

<img src="docs/prints/computador-promocoes.webp" alt="Tela Promoções no computador, com nova promoção e a lista (dados de exemplo)" width="100%">

<img src="docs/prints/computador-frete.webp" alt="Tela Frete no computador, com a regra do frete e o preço por bairro (dados de exemplo)" width="100%">

Pedidos do site (F4):

- **O pedido do site entra sozinho no painel**: o site avisa a cada passo (`pedido.criado`, `pedido.pago`, `pedido.estornado`, `pedido.cancelado`) em `/interno/eventos`, só com o token secreto.
- **Só vira venda depois de pago**: o estoque baixa na confirmação do pagamento, com a taxa do dia, as parcelas e o comprovante. O estorno devolve as peças.
- **À prova de repetição**: o mesmo evento duas vezes não faz nada de novo. Se o webhook e a volta da cliente confirmam o mesmo pagamento ao mesmo tempo, o estoque baixa uma vez só (concorrência otimista no D1). "Pago" sem "criado" cria o pedido já pago.
- **Não concluídos**: quem começou o pedido no site e não pagou aparece numa aba própria (e num aviso no Início), com "Chamar no WhatsApp", "Pagou por fora" e "Desistiu". Não conta como venda.
- A cliente do site é achada pelo WhatsApp e o bairro pela tabela de frete, para o mapa de vendas (M1).

<img src="docs/prints/computador-nao-concluidos.webp" alt="Pedidos do site não concluídos no computador, com Chamar no WhatsApp, Pagou por fora e Desistiu (dados de exemplo)" width="100%">

Despesas e financeiro (F3):

- **Lucro de verdade**: lucro bruto = vendas − custo das peças − taxas da maquininha − motoboy. Lucro do mês e sobra no caixa, o mês linha a linha comparado ao anterior e avisos quando falta custo, taxa ou valor do motoboy.
- **Taxas da maquininha** por forma de pagamento; cada venda guarda a taxa do dia.
- **Despesas em poucos toques**, **contas a pagar** com vencimento e "atrasada", e a compra de mercadoria já dando **entrada no estoque**.
- **Gráficos no Início**: vendas e despesas por dia, os 6 mais vendidos e como as clientes pagaram. SVG próprio, com legenda, dica ao tocar, teclado, tabela e cores validadas para daltonismo nos dois temas.

<img src="docs/prints/computador-financeiro.webp" alt="Tela Financeiro no computador: lucro bruto, gráfico de vendas e despesas por dia e o mês linha a linha (dados de exemplo)" width="100%">

Vendas e pedidos (F2):

- **Venda de balcão em 2 toques**: tocar no produto e "Salvar venda" (Pix, pago e "levou agora" já vêm marcados). Atacado automático com 3 peças ou mais, crédito +10% e débito +5%, desconto, preço mudado à mão com motivo e frete pela tabela do bairro.
- **Prévia ao vivo** do total, calculada pela mesma regra que o servidor usa para conferir antes de salvar.
- **"Só tem N"**: se a venda passar do estoque registrado, o painel avisa e a dona confirma.
- **Pedidos de todas as origens** (loja, WhatsApp, Instagram e o site) com os botões "Saiu para entrega", "Marcar entregue", "Cliente retirou", "Recebi o pagamento", WhatsApp da cliente e **romaneio** para imprimir. Cancelar devolve as peças ao estoque e nada é apagado.
- **Entregas do dia** por região e bairro, com link do mapa e frete cobrado × custo do motoboy.
- **Clientes**: busca por nome ou WhatsApp, histórico, total gasto, quem compra no atacado e quem sumiu há 60 dias.
- **Lançamentos do mês** e a lista real de pedidos em andamento no Início.

O site pelo painel (F5 e F5b):

- **O painel entrega o catálogo e o frete para o site** (`/interno/catalogo` e `/interno/frete`), só com um token secreto, pelo Service Binding da Cloudflare. Teste de aceite feito com o próprio Worker do site.
- **Pausar a loja com um botão** (férias, feriado), com mensagem para as clientes. O Início avisa quando a loja está pausada.
- **Aviso no topo do site** com data para acabar ("Frete grátis hoje em Belém!").
- **Dados da loja no site**: endereço, e-mail, a linha "sobre a loja" e o WhatsApp dos pedidos.
- **Regras de venda**: a partir de quantas peças vale o atacado e o acréscimo do cartão pelo site.
- **Depoimentos**: adicionar os reais e esconder os de exemplo.
- **Desligar o modo demonstração**, só depois de trocar o endereço de exemplo pelo real.

Produtos e estoque (F1):

- **Catálogo do site dentro do painel**: os 26 produtos, as 9 categorias, as fotos e os tamanhos foram importados do site, e o painel monta o catálogo no formato que o site já usa. Um teste garante que ele nasce **idêntico** ao do site.
- **Estoque por tamanho**, com − / + num toque e contagem ao tocar no número. Avisos de "acabando" e "esgotado", e "não contado" até a dona contar.
- **Nada some sem rastro**: toda mudança de estoque vira um movimento (contagem, entrada, ajuste com motivo), e toda mudança de produto ou categoria vai para a auditoria com o antes e o depois.
- **Desfazer** a última mudança, direto no aviso de "Salvo".
- **Produtos**: criar, editar preço, atacado, custo (que nunca vai para o site), tecido, descrição, destaque e tamanhos, e tirar do site sem apagar.
- **Categorias**: criar, renomear (os produtos vão junto), ordenar e desativar.

Base (F0):

- **Início com o mês num relance**: frase-resumo ("Em dezembro de 2026: R$ 323,24 vendidos em 3 pedidos…"), seletor de mês e seis números: vendido, recebido (com o que falta receber), despesas, lucro bruto, resultado e entregas pendentes, com a comparação com o mês anterior.
- **Celular primeiro**: barra de navegação no pé da tela, botão "Vender" no centro, toques de 44 px, campos de 16 px. No computador vira menu lateral.
- **Identidade da marca**: preto, dourado champanhe e off-white, Cormorant Garamond e Montserrat, iguais ao site. Tema claro e escuro, seguindo o celular.
- **Instalável como app** (PWA), com ícone na tela inicial.
- **Login por e-mail** com o Cloudflare Access, conferido de novo pelo próprio painel.
- **Banco completo** desde o início: produtos e variações, movimentos de estoque, pedidos, pagamentos, entregas, despesas, trocas, promoções, auditoria e os 89 bairros atendidos.

A caminho: fotos pelo celular, o site lendo o catálogo do painel no ar, pedidos do site entrando sozinhos e o mapa de vendas da Grande Belém (veja o [Roteiro](#roteiro)).

## Telas

| Relatórios |
|---|
| <img src="docs/prints/celular-relatorios.webp" alt="Relatórios no celular" width="320"> |

| Promoções | Sugestão na venda |
|---|---|
| <img src="docs/prints/celular-promocoes.webp" alt="Promoções no ar e nova promoção"> | <img src="docs/prints/celular-venda-promocao.webp" alt="Lançar venda sugerindo a promoção com o botão Aplicar"> |

| Configurações | Frete | Equipe |
|---|---|---|
| <img src="docs/prints/celular-configuracoes.webp" alt="Configurações com atalhos para frete, equipe, site e taxas"> | <img src="docs/prints/celular-frete.webp" alt="Preço por bairro com Salvar e aviso de Desfazer"> | <img src="docs/prints/celular-equipe.webp" alt="Equipe com formulário de nova pessoa"> |

| Não concluídos | Pedido pago no site | Aviso no Início |
|---|---|---|
| <img src="docs/prints/celular-nao-concluidos.webp" alt="Aba Não concluídos com Pagando agora e Não pagou"> | <img src="docs/prints/celular-pedido-site.webp" alt="Pedido pago no site com Pix no site e histórico do site"> | <img src="docs/prints/celular-inicio-aviso-site.webp" alt="Início avisando que 2 clientes não concluíram o pedido no site"> |

<img src="docs/prints/computador-pedido-site.webp" alt="Pedido do site no computador" width="100%">

| Início com gráficos | Dica do gráfico | Tema escuro |
|---|---|---|
| <img src="docs/prints/celular-inicio.webp" alt="Início com lucro bruto, gráfico por dia, mais vendidos e formas de pagamento"> | <img src="docs/prints/celular-grafico.webp" alt="Gráfico de vendas e despesas por dia com a dica do dia tocado"> | <img src="docs/prints/celular-grafico-escuro.webp" alt="Gráfico no tema escuro"> |

| Financeiro | Nova despesa | Contas a pagar |
|---|---|---|
| <img src="docs/prints/celular-financeiro.webp" alt="Financeiro no celular"> | <img src="docs/prints/celular-despesas.webp" alt="Nova despesa: compra de mercadoria com entrada no estoque"> | <img src="docs/prints/celular-contas.webp" alt="Contas a pagar com atrasada e vence em"> |

<img src="docs/prints/computador-despesas.webp" alt="Despesas no computador" width="100%">

| Lançar venda | Pedidos | Romaneio |
|---|---|---|
| <img src="docs/prints/celular-venda.webp" alt="Lançar venda com atacado, crédito, entrega e prévia do total"> | <img src="docs/prints/celular-pedidos.webp" alt="Pedidos em andamento com os botões de cada passo"> | <img src="docs/prints/celular-romaneio.webp" alt="Romaneio para imprimir"> |

| Um pedido | Clientes | Lançamentos do mês |
|---|---|---|
| <img src="docs/prints/celular-pedido.webp" alt="Detalhe do pedido com itens, totais, entrega e histórico"> | <img src="docs/prints/celular-clientes.webp" alt="Clientes com histórico e selos de atacado"> | <img src="docs/prints/celular-lancamentos.webp" alt="Lançamentos do mês"> |

| Estoque no celular | Desfazer a última mudança | Tema escuro |
|---|---|---|
| <img src="docs/prints/celular-estoque.webp" alt="Estoque no celular, com − e + por tamanho"> | <img src="docs/prints/celular-desfazer.webp" alt="Aviso de salvo com o botão Desfazer"> | <img src="docs/prints/celular-estoque-escuro.webp" alt="Estoque no tema escuro"> |

| Produtos | Um produto | Categorias |
|---|---|---|
| <img src="docs/prints/celular-produtos.webp" alt="Lista de produtos com foto, preço e selo No site"> | <img src="docs/prints/celular-produto.webp" alt="Produto com dados do site, tamanhos e estoque, fotos e histórico"> | <img src="docs/prints/celular-categorias.webp" alt="Categorias com ordem, renomear e desativar"> |

| Site da loja | Pausar a loja | Início com a loja pausada |
|---|---|---|
| <img src="docs/prints/celular-site.webp" alt="Tela Site da loja: pausa, aviso, dados, regras, depoimentos e demonstração"> | <img src="docs/prints/celular-site-pausar.webp" alt="Loja pausada com o botão Desfazer"> | <img src="docs/prints/celular-inicio-pausada.webp" alt="Início avisando que a loja está pausada no site"> |

<img src="docs/prints/computador-estoque.webp" alt="Estoque no computador" width="100%">

| Pedidos no Início | Tema escuro | Ainda sem lançamentos |
|---|---|---|
| <img src="docs/prints/celular-inicio-pedidos.webp" alt="Pedidos em andamento no Início"> | <img src="docs/prints/celular-inicio-escuro.webp" alt="Início no celular, tema escuro"> | <img src="docs/prints/celular-vazio.webp" alt="Início sem lançamentos, com a frase que diz o que fazer"> |

| Menu no celular | Tela que ainda vai chegar | Computador, tema escuro |
|---|---|---|
| <img src="docs/prints/celular-menu.webp" alt="Menu completo no celular"> | <img src="docs/prints/celular-em-breve.webp" alt="Tela de Lançar venda dizendo em que fase chega"> | <img src="docs/prints/computador-inicio-escuro.webp" alt="Início no computador, tema escuro"> |

## Do protótipo ao produto

O painel nasceu de um protótipo feito no Claude, que guardava os dados no próprio chat. Dele vieram a organização da tela, os textos no jeito da dona ("Recebi o pagamento", "Saiu para entrega", "Cliente retirou") e as regras da loja: atacado a partir de 3 peças, acréscimo de 10% no crédito e 5% no débito.

| | Protótipo | Produto |
|---|---|---|
| Dados | no próprio chat | Cloudflare D1, com histórico e auditoria |
| Acesso | quem tivesse o link | login por e-mail (Cloudflare Access) |
| Valores | número com vírgula | centavos inteiros, fuso de Belém |
| Pedidos do site | lançados à mão | chegam sozinhos (F4) |
| Excluir | apagava | cancela e registra quem fez |

<sub>O print lado a lado do protótipo entra aqui quando a tela de vendas (F2) estiver pronta.</sub>

## Arquitetura

```mermaid
flowchart LR
  cliente(["Cliente no celular"]) --> site["Site da loja<br/>Worker santana-fit-site"]
  site -->|link de pagamento| ip["InfinitePay"]
  ip -.->|webhook| site
  site == "Service Binding + token<br/>/interno/catalogo e /interno/frete" ==> painel
  dona(["Dona da loja<br/>e administrador"]) --> access["Cloudflare Access<br/>código por e-mail"]
  access --> painel["Painel<br/>Worker santana-fit-controle"]
  painel --> d1[("D1<br/>pedidos, estoque,<br/>clientes, caixa")]
  painel -.-> r2[("R2<br/>fotos e recibos (F6)")]
```

- **Um Worker só** entrega o app e responde a API (`/api/*`). Todo pedido passa pelo Worker antes, inclusive os arquivos do app, e nada sai sem login válido.
- **O site conversa com o painel por Service Binding** (Worker para Worker, dentro da Cloudflare), sem passar pela internet pública nem pelo login, e com um token secreto. O site lê daqui o catálogo e o frete, com cache de 60 s e plano B se o painel cair. Contrato e teste de aceite em [docs/integracao.md](docs/integracao.md).
- **Uma fonte da verdade por dado**: o painel é dono de produtos, estoque, pedidos, clientes, despesas e configurações.

Decisões e motivos em [docs/decisoes.md](docs/decisoes.md).

## Tecnologias

| | |
|---|---|
| **Servidor** | Cloudflare Workers, [Hono](https://hono.dev) e [Zod](https://zod.dev), em TypeScript |
| **Banco** | Cloudflare D1 (SQLite), com migrations versionadas em `migrations/` |
| **App** | [Preact](https://preactjs.com) + [Vite](https://vite.dev): 15 KB de JavaScript comprimido, rápido em internet fraca |
| **Login** | Cloudflare Access (código no e-mail) + conferência do JWT com [jose](https://github.com/panva/jose) |
| **Visual** | CSS próprio com os tokens da marca, ícones [Lucide](https://lucide.dev), fontes servidas pelo próprio painel |
| **Testes** | [Vitest](https://vitest.dev) |
| **Deploy** | Workers Builds: cada push na `main` publica sozinho |

## Como rodar localmente

Precisa do Node.js 22 ou mais novo.

```bash
npm install
cp .dev.vars.example .dev.vars   # login simulado, só na sua máquina
npm run db:migrar                # cria o banco local
npm run db:exemplo               # opcional: dados de EXEMPLO para testar
npm run dev                      # http://localhost:8787
```

- `npm run verificar`: confere os tipos e roda os testes.
- `npm run build`: gera o app em `dist/`.
- `npm run db:zerar`: apaga o banco local e cria de novo.

No `wrangler dev`, o login é simulado com o e-mail de `.dev.vars`. Isso só funciona em `localhost` e com `AMBIENTE=desenvolvimento`; no ar, o painel sempre exige o Cloudflare Access.

## Deploy

Duas formas, que publicam o mesmo painel e usam o mesmo banco:

- **Pelo Git** (Workers Builds): a Cloudflare acompanha a `main` e, a cada merge, roda `npm run build` e `npm run deploy`.
- **Direto**: `npm run deploy:direto`, com um token da Cloudflare. Os arquivos do app vão embutidos no Worker.

As migrations do D1 são aplicadas em todo deploy. O passo a passo (deploy, Access, usuários e backup) está em [docs/cloudflare.md](docs/cloudflare.md).

## Segurança e privacidade

- **Login em duas camadas**: o Cloudflare Access só deixa passar e-mails liberados (código enviado ao e-mail), e o painel confere de novo a assinatura do token e se o e-mail está ativo na tabela `usuarios`. Sem configuração, o painel recusa tudo.
- **Nenhum dado da loja no repositório**: clientes, pedidos, custos e e-mails ficam só no D1. O repositório é público e só tem código e informações que já estão no site.
- **Nenhum segredo no código**: chaves e tokens ficam como *secrets* na Cloudflare.
- **Nada some sem rastro**: estoque só muda por movimentos, cancelar não apaga, e a auditoria guarda quem fez o quê.
- **LGPD**: o mínimo de dados pessoais, análises por bairro e nunca por pessoa, endereço exato só para entregas pendentes.

## Mapa de vendas

Fase M1 ✔ (versão leve, sem servidor de mapa e sem R2): mapa da Grande Belém desenhado em SVG com o centro de cada bairro, pintado pela faixa de frete e dimensionado pelas entregas do mês, filtro por região e tabela alternativa. Ficam para depois o mapa de ruas (abaixo) e a rota do dia. Plano original: mapa da Grande Belém (Belém, Icoaraci, Outeiro, Mosqueiro, Ananindeua, Marituba e Benevides) com os bairros pintados por faixa de frete, vendas por bairro e a rota do dia. Será feito com [MapLibre GL JS](https://maplibre.org) e um recorte do mapa [Protomaps](https://protomaps.com) servido pelo próprio painel, sem chave paga.

Os 89 bairros, com distância e frete desde a loja, já estão em [`data/bairros-grande-belem.json`](data/bairros-grande-belem.json) e no banco. Centro de cada bairro pelo OpenStreetMap (Nominatim) e distância de carro pelo OSRM. Dados de mapa © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright).

Análise sempre por bairro, sem expor clientes.

## Roteiro

- [x] **F0 · Base**: Worker + Hono + D1 com migrations, login com Access, Início no layout do protótipo, PWA, testes e deploy
- [x] **F1 · Produtos e estoque**: os 26 produtos do site importados, categorias, tamanhos, movimentos, alertas, auditoria e desfazer
- [ ] **F1b · Fotos**: enviar do celular, reduzir no aparelho, ordenar, guardar no R2
- [ ] **F5 · Painel → site**: `/interno/catalogo` e `/interno/frete` com token ✔ (aceite local aprovado); falta ligar o site no ar
- [x] **F5b · Site**: aviso do topo, pausar a loja, dados da loja, depoimentos, regra de cartão e atacado, demonstração
- [ ] **F5c · Frete, equipe e promoções**: frete por bairro, regra do frete, equipe e promoções no painel ✔; falta o checkout do site aplicar as promoções
- [x] **F2 · Vendas, pedidos e clientes**: venda de balcão em 2 toques, status, romaneio, WhatsApp da cliente, entregas, lançamentos
- [x] **F3 · Despesas e financeiro**: despesas, contas a pagar, taxas da maquininha, lucro bruto, gráficos do mês
- [x] **M1 · Mapa de vendas**: bairros por faixa de frete e entregas por bairro ✔; falta a rota do dia do motoboy
- [x] **F4 · Site → painel**: pedidos, pagamento, estorno e não concluídos chegam sozinhos (o webhook da InfinitePay fica ligado só depois de um teste com pagamento real)
- [ ] **F6 · Relatórios e extras**: relatórios, produtos parados e CSV ✔ (F6a); trocas, devoluções e crédito ✔ (F6b); faltam backups e anexos

O histórico de versões está no [CHANGELOG](CHANGELOG.md).

## Autor

Desenvolvido por [@gabrigout](https://github.com/gabrigout).

<sub>O código está sob a licença MIT (veja [LICENSE](LICENSE)). O nome, a logo e a identidade da Santana Fit pertencem à loja e não estão incluídos na licença. A pasta `modelo/` guarda o modelo Spark Admin (ThemeWagon), usado só como referência de layout.</sub>
