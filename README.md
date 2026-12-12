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
![Status](https://img.shields.io/badge/status-F2%20·%20vendas%20e%20pedidos-c8a35a)

<img src="docs/prints/computador-inicio.webp" alt="Início do painel no computador, com o resumo do mês e os seis números (dados de exemplo)" width="100%">

<sub>Prints com dados de exemplo. Nenhum dado real de cliente aparece neste repositório.</sub>

</div>

## Sobre

A Santana Fit é uma loja de moda fitness feminina de Belém-PA que vende no varejo e no atacado, pelo site, pelo WhatsApp, pelo Instagram e na loja física. Até aqui, cada venda ficava num lugar diferente: no app da maquininha, na conversa do WhatsApp, num caderno.

Este painel é o lugar único da loja. A dona abre no celular e, em poucos segundos, sabe quanto vendeu, quanto recebeu, o que falta entregar e o que está acabando no estoque. Depois, o site passa a mandar os pedidos para cá sozinho e a ler daqui os produtos, os preços e o estoque.

É um trabalho real para uma cliente e faz parte do meu portfólio.

## Recursos

Vendas e pedidos (F2):

- **Venda de balcão em 2 toques**: tocar no produto e "Salvar venda" (Pix, pago e "levou agora" já vêm marcados). Atacado automático com 3 peças ou mais, crédito +10% e débito +5%, desconto, preço mudado à mão com motivo e frete pela tabela do bairro.
- **Prévia ao vivo** do total, calculada pela mesma regra que o servidor usa para conferir antes de salvar.
- **"Só tem N"**: se a venda passar do estoque registrado, o painel avisa e a dona confirma.
- **Pedidos de todas as origens** (loja, WhatsApp, Instagram e, depois, o site) com os botões "Saiu para entrega", "Marcar entregue", "Cliente retirou", "Recebi o pagamento", WhatsApp da cliente e **romaneio** para imprimir. Cancelar devolve as peças ao estoque e nada é apagado.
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

- **Início com o mês num relance**: frase-resumo ("Em dezembro de 2026: R$ 323,24 vendidos em 3 pedidos…"), seletor de mês e seis números: vendido, recebido, a receber, despesas, resultado e entregas pendentes, com a comparação com o mês anterior.
- **Celular primeiro**: barra de navegação no pé da tela, botão "Vender" no centro, toques de 44 px, campos de 16 px. No computador vira menu lateral.
- **Identidade da marca**: preto, dourado champanhe e off-white, Cormorant Garamond e Montserrat, iguais ao site. Tema claro e escuro, seguindo o celular.
- **Instalável como app** (PWA), com ícone na tela inicial.
- **Login por e-mail** com o Cloudflare Access, conferido de novo pelo próprio painel.
- **Banco completo** desde o início: produtos e variações, movimentos de estoque, pedidos, pagamentos, entregas, despesas, trocas, promoções, auditoria e os 89 bairros atendidos.

A caminho: fotos pelo celular, o site lendo o catálogo do painel, venda em menos de 30 segundos, pedidos e entregas, despesas e o mapa de vendas da Grande Belém (veja o [Roteiro](#roteiro)).

## Telas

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

| Início no celular | Tema escuro | Ainda sem lançamentos |
|---|---|---|
| <img src="docs/prints/celular-inicio.webp" alt="Início no celular, tema claro"> | <img src="docs/prints/celular-inicio-escuro.webp" alt="Início no celular, tema escuro"> | <img src="docs/prints/celular-vazio.webp" alt="Início sem lançamentos, com a frase que diz o que fazer"> |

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

Planejado junto com a F3: mapa da Grande Belém (Belém, Icoaraci, Outeiro, Mosqueiro, Ananindeua, Marituba e Benevides) com os bairros pintados por faixa de frete, vendas por bairro e a rota do dia. Será feito com [MapLibre GL JS](https://maplibre.org) e um recorte do mapa [Protomaps](https://protomaps.com) servido pelo próprio painel, sem chave paga.

Os 89 bairros, com distância e frete desde a loja, já estão em [`data/bairros-grande-belem.json`](data/bairros-grande-belem.json) e no banco. Centro de cada bairro pelo OpenStreetMap (Nominatim) e distância de carro pelo OSRM. Dados de mapa © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright).

Análise sempre por bairro, sem expor clientes.

## Roteiro

- [x] **F0 · Base**: Worker + Hono + D1 com migrations, login com Access, Início no layout do protótipo, PWA, testes e deploy
- [x] **F1 · Produtos e estoque**: os 26 produtos do site importados, categorias, tamanhos, movimentos, alertas, auditoria e desfazer
- [ ] **F1b · Fotos**: enviar do celular, reduzir no aparelho, ordenar, guardar no R2
- [ ] **F5 · Painel → site**: `/interno/catalogo` e `/interno/frete` com token ✔ (aceite local aprovado); falta ligar o site no ar
- [x] **F5b · Site**: aviso do topo, pausar a loja, dados da loja, depoimentos, regra de cartão e atacado, demonstração
- [ ] **F5c · Frete e promoções**
- [x] **F2 · Vendas, pedidos e clientes**: venda de balcão em 2 toques, status, romaneio, WhatsApp da cliente, entregas, lançamentos
- [ ] **F3 · Despesas, financeiro e mapa**: lucro bruto, gráfico do mês, mapa por faixa de frete
- [ ] **F4 · Site → painel**: pedidos do site entrando sozinhos e baixando o estoque
- [ ] **F6 · Relatórios e extras**: CSV, produtos parados, trocas, backups, anexos

O histórico de versões está no [CHANGELOG](CHANGELOG.md).

## Autor

Desenvolvido por [@gabrigout](https://github.com/gabrigout).

<sub>O código está sob a licença MIT (veja [LICENSE](LICENSE)). O nome, a logo e a identidade da Santana Fit pertencem à loja e não estão incluídos na licença. A pasta `modelo/` guarda o modelo Spark Admin (ThemeWagon), usado só como referência de layout.</sub>
