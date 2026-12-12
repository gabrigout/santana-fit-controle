# Integração loja ↔ painel

Como o site da loja (`santana-fit-site`) e o painel (`santana-fit-controle`) conversam. O contrato do lado do site está em `docs/painel.md` do site.

| Fase | O quê | Situação |
|---|---|---|
| **F5** | catálogo e frete do painel → site (`/interno/catalogo`, `/interno/frete`) | rotas prontas e testadas; falta ligar no ar (abaixo) |
| **F4** | pedidos do site → painel (`/interno/eventos`) | rota pronta e testada no painel; falta o site mandar os eventos (abaixo) |

## Ligar no ar (F5)

1. **Token**: um valor longo e aleatório guardado como segredo `INTEGRACAO_TOKEN` nos **dois** Workers (`santana-fit-controle` e `santana-fit-site`). Nunca no repositório, no chat ou em print.
2. **Service Binding** no `wrangler.jsonc` do site (a linha já está lá, comentada): `"services": [{ "binding": "PAINEL", "service": "santana-fit-controle" }]`, e publicar o site.
3. **Conferir**: `https://<site>/api/catalogo.js` com o cabeçalho `x-fonte: painel`.

### Teste de aceite (feito localmente em 12/12/2026)

Painel e site (branch `gestao-pelo-painel`) rodando no `wrangler dev`, ligados por `PAINEL_URL` e token, banco local só com as migrations:

| # | Teste | Resultado |
|---|---|---|
| 1 | `/interno/catalogo` com o token: o site aceita | 26 de 26 produtos, nenhum descartado, `x-fonte: painel` |
| 2 | sem token ou com token errado | 401, sem dado nenhum |
| 3 | catálogo do painel × `produtos.js` do site | igual (produtos, categorias, depoimentos, loja e configurações) |
| 4 | mudar um preço no painel | apareceu no site em 25 s |
| 5 | desativar um produto | sumiu do site em até 60 s |
| 6 | painel fora do ar | o site seguiu respondendo com a última cópia boa (catálogo, páginas e frete) |

Os itens 1, 2 e 3 também rodam a cada mudança em `tests/interno.test.ts` e `tests/catalogo.test.ts`.

## Como os dois Workers se falam

Os dois Workers estão na mesma conta Cloudflare. O site chama o painel por **Service Binding**:

```jsonc
// wrangler.jsonc do site
"services": [{ "binding": "PAINEL", "service": "santana-fit-controle" }]
```

```js
// worker do site
await env.PAINEL.fetch("https://painel/interno/eventos", {
  method: "POST",
  headers: { "content-type": "application/json", authorization: `Bearer ${env.INTEGRACAO_TOKEN}` },
  body: JSON.stringify(evento),
});
```

- A chamada vai de Worker para Worker, dentro da Cloudflare. Não passa pela internet pública nem pelo Cloudflare Access.
- **Segunda camada**: o painel exige o token `INTEGRACAO_TOKEN`, guardado como *secret* nos dois Workers (`wrangler secret put INTEGRACAO_TOKEN`). Sem ele, recusa.
- As rotas `/interno/*` ficam **antes** do login no painel, e só elas. Qualquer outra rota continua exigindo o Access.

Se o Service Binding não puder ser usado, o plano B é HTTPS com o mesmo token mais uma assinatura HMAC do corpo, com uma exceção no Access só para `/interno/*`.

## Eventos (site → painel)

`POST /interno/eventos`, com o mesmo token. Código: `src/worker/eventos.ts`; testes: `tests/eventos.test.ts`.

| Evento | Quando o site manda | O que o painel faz |
|---|---|---|
| `pedido.criado` | criou o link de pagamento | cria o pedido do site com pagamento `aguardando` (aparece em **Não concluídos**, não conta como venda, não mexe no estoque) |
| `pedido.pago` | o `payment_check` confirmou | marca como pago, grava o pagamento (método, parcelas, taxa, comprovante) e baixa o estoque |
| `pedido.estornado` | a InfinitePay estornou | marca como estornado e devolve ao estoque |
| `pedido.cancelado` | o pagamento foi cancelado | cancela; se já estava pago, estorna e devolve ao estoque |

A tabela completa (o que cada evento faz em cada situação do pedido) está na decisão 30 de `docs/decisoes.md`.

A confirmação pode vir de dois lugares do site: do **webhook** da InfinitePay (quando existir) ou da **volta da cliente** para `/pedido` (`/api/confirmar`). Os dois podem chegar juntos: o painel baixa o estoque uma vez só (decisão 29).

### Formato

```json
{
  "id": "evt_SF-20261202-a68b552a_pago",
  "tipo": "pedido.criado",
  "ocorrido_em": "2026-12-02T15:04:05-03:00",
  "pedido": {
    "order_nsu": "SF-20261202-a68b552a",
    "origem": "site",
    "itens": [{ "produto_id": "conjunto-aliny", "nome": "Conjunto Aliny", "variacao": "Único", "qtd": 2, "unit_centavos": 3999 }],
    "atacado": false,
    "frete_centavos": 690,
    "total_centavos": 8688,
    "cliente": { "nome": "...", "whatsapp": "5591..." },
    "entrega": { "tipo": "entrega", "regiao": "Belém", "bairro": "Marco", "endereco": "...", "numero": "...", "complemento": "...", "referencia": "...", "cep": "66000000" },
    "pagamento": { "metodo": "pix", "parcelas": 1, "transaction_nsu": "...", "slug": "...", "comprovante_url": "https://..." }
  }
}
```

- `id`: único por evento. Sugestão: `evt_<order_nsu>_<passo>` (`..._criado`, `..._pago`); assim o webhook e a volta da cliente mandam o mesmo id e o segundo nem é processado.
- `ocorrido_em`: ISO com fuso (`-03:00`). Define o dia da venda (no fuso de Belém) e a hora do pagamento.
- Valores em **centavos** (inteiros). `unit_centavos` é o preço da peça sem o acréscimo do cartão.
- `total_centavos`: no `criado`, o preço do Pix (itens + frete); no `pago`, **o valor que a cliente pagou** (`paid_amount`). Se for maior que itens + frete, a diferença vira "acréscimo do cartão" no pedido.
- `variacao`: o texto do tamanho (e cor, quando houver), como o site já manda (`"Único"`, `"M"`). Produto ou tamanho que o painel não conhece entra pelo nome, sem mexer no estoque.
- `metodo`: `pix`, `credito` ou `debito` (`capture_method` da InfinitePay: `pix` → `pix`, `credit_card` → `credito`).
- **Eventos curtos**: no `pago`, `estornado` e `cancelado`, basta `order_nsu` (mais `total_centavos` e `pagamento` no `pago`). Itens, cliente e entrega só são obrigatórios no `criado`, e quando vierem, vêm juntos.

### Respostas

| Código | Quando | O que o site faz |
|---|---|---|
| 200 `{ "resultado": "feito" }` | gravou | nada |
| 200 `{ "resultado": "repetido" }` | esse `id` já tinha sido gravado | nada |
| 200 `{ "resultado": "ignorado" }` | não muda nada (ex.: `pago` de pedido já pago) | nada |
| 400 | evento fora do formato (a mensagem diz o campo) | guarda e avisa; não adianta repetir |
| 401 / 503 | token errado / painel sem token configurado | confere o segredo |
| 404 | evento curto de um pedido que o painel ainda não tem | manda o `criado` e repete |
| 409 | o número do pedido é de uma venda que não é do site | guarda e avisa |
| 500 | falha passageira (o erro fica em `eventos_integracao`) | tenta de novo mais tarde |

### Garantias do painel

- **Idempotência**: todo evento fica em `eventos_integracao` (com o erro, quando falha). Evento repetido não faz nada de novo; o pedido é achado pelo `order_nsu` (único).
- **Concorrência**: dois eventos ao mesmo tempo para o mesmo pedido não baixam o estoque duas vezes (decisão 29).
- **Pago sem criado**: se o `pago` trouxer o pedido completo, o painel cria o pedido já pago.
- **Não concluídos**: pedido do site `aguardando` aparece numa aba de Pedidos e num aviso no Início ("Pagando agora" na 1ª hora, depois "Não pagou"), para a dona chamar a cliente, marcar "Pagou por fora" (baixa o estoque) ou "Desistiu".
- A cliente é achada pelo WhatsApp (ou cadastrada) e o bairro pela tabela de frete, para o mapa de vendas.

### Teste de aceite do painel (feito localmente em 12/12/2026)

Painel no `wrangler dev`, banco local com os dados de exemplo, eventos de exemplo mandados como o site mandaria:

| # | Teste | Resultado |
|---|---|---|
| 1 | sem token / token errado | 401, nada gravado |
| 2 | evento fora do formato | 400 com o campo |
| 3 | `criado` | pedido em Não concluídos, estoque igual, fora das vendas |
| 4 | o mesmo `criado` de novo | "repetido" |
| 5 | `pago` (Pix) | pago, estoque baixou 2, entrou em Entregas e nas vendas |
| 6 | dois `pago` do mesmo pedido ao mesmo tempo (cartão com acréscimo) | um "feito", um "ignorado"; estoque baixou uma vez |
| 7 | `estornado` | estornado, as 2 peças voltaram |
| 8 | 8 eventos | 8 gravados em `eventos_integracao`, nenhum erro |

Falta o aceite com o Worker do site mandando os eventos de verdade (depende dos passos abaixo).

### O que falta no site (`santana-fit-site`, branch própria)

Hoje o `worker/index.js` do site cria o link e confere o pagamento, mas não guarda o pedido nem avisa o painel. Passos propostos, nesta ordem:

1. **Ligar o Service Binding** `PAINEL` no `wrangler.jsonc` (a linha já está lá, comentada) e publicar. É o mesmo passo da F5.
2. **`checkout`**: depois de criar o link, mandar `pedido.criado` com o pedido inteiro, sem segurar a resposta da cliente:

   ```js
   // fetch(request, env, ctx): passar o ctx até o checkout
   ctx.waitUntil(avisarPainel(env, {
     id: `evt_${orderNsu}_criado`, tipo: "pedido.criado", ocorrido_em: agoraBelem(),
     pedido: {
       order_nsu: orderNsu, origem: "site", atacado: ped.atacado,
       itens: ped.itens.map((i) => ({ produto_id: i.id, nome: i.nome, variacao: i.tamanho || "Único", qtd: i.qtd, unit_centavos: i.unitCentavos })),
       frete_centavos: ped.entrega.freteCentavos, total_centavos: ped.totalCentavos,
       cliente: { nome, whatsapp: telefone },
       entrega: ped.entrega,
     },
   }));
   ```

3. **`confirmar`**: quando `pago` for `true`, mandar o evento curto `pedido.pago` (`id: evt_<order_nsu>_pago`, `total_centavos: paid_amount`, `pagamento: { metodo, parcelas, transaction_nsu, slug }`).
4. **`avisarPainel`**: `POST https://painel/interno/eventos` pelo binding, com o token e timeout curto (como o `chamarPainel`). Se a resposta for 404, 500 ou não vier, guardar o evento numa fila e repetir (Cloudflare Queues, ou uma tabela de pendentes num D1 do site), sempre na ordem `criado` → `pago`.
5. **Webhook** (`/api/webhook/infinitepay`, depois): não é assinado, então consultar o `payment_check` antes de mandar `pago`, `estornado` ou `cancelado`.

O site continua vendendo normalmente se o painel estiver fora: o aviso ao painel nunca bloqueia o checkout.

## Catálogo (painel → site)

| Rota | O que devolve | Código |
|---|---|---|
| `GET /interno/catalogo` | o objeto `window.SANTANA`: configurações do site, categorias e produtos ativos com foto, e (opcional) `promocoes` no ar hoje: `{id, nome, tipo, alvo_tipo, alvo, valor, inicio, fim}` | `src/worker/catalogo.ts` |
| `GET /interno/frete` | o formato do `frete.json`: origem, regra e bairros por região | `src/worker/frete.ts` |

- Sem custo, margem, cliente ou pedido: o catálogo é público.
- `estoque`, `estoquePorTamanho` e `esgotado` só vão quando todos os tamanhos do produto foram contados.
- Produto sem foto, sem tamanho ativo ou de categoria desativada fica de fora.
- Depoimentos de exemplo só vão com a demonstração ligada; aviso vencido não vai.
- Bairros em ordem alfabética do português; regiões na ordem de cadastro (Belém, Icoaraci, Outeiro, Ananindeua, Marituba, Benevides, Mosqueiro).
- O token é comparado por hash (SHA-256) em tempo constante. Sem o segredo configurado, o painel responde 503 a tudo em `/interno/*`.

- O site guarda a resposta em cache por 60 a 300 segundos (Cache API).
- **Plano B**: se o painel não responder, o site usa a última versão guardada ou o `produtos.js`.
- O site mostra "esgotado" e o servidor do site confere o estoque no checkout.
- **Migração em duas etapas**: primeiro o painel importa o `produtos.js` (F1) e fica sincronizado; depois o site passa a ler do painel e o `produtos.js` vira só plano B (F5).
