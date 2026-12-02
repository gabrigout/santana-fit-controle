# Integração loja ↔ painel

Como o site da loja (`santana-fit-site`) e o painel (`santana-fit-controle`) vão conversar. É o plano das fases **F4** (pedidos do site → painel) e **F5** (catálogo do painel → site). Nada disto está ligado ainda: hoje as rotas `/interno/*` do painel respondem 404.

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

| Evento | Quando | O que o painel faz |
|---|---|---|
| `pedido.criado` | o site criou o link de pagamento | cria o pedido com pagamento `aguardando` |
| `pedido.pago` | o pagamento foi confirmado (`payment_check`) | marca como pago e baixa o estoque |
| `pedido.estornado` | a InfinitePay estornou | marca como estornado e devolve ao estoque |
| `pedido.cancelado` | o pagamento foi cancelado | marca como cancelado e devolve ao estoque, se tinha baixado |

A confirmação de pagamento pode vir de dois lugares no site: do **webhook** da InfinitePay (`/api/webhook/infinitepay`) ou da **volta da cliente** para `/pedido` (`/api/confirmar`). O webhook não é assinado, então o site sempre consulta `payment_check` antes de acreditar nele.

### Formato

```json
{
  "id": "evt_01J...",
  "tipo": "pedido.pago",
  "ocorrido_em": "2026-12-02T15:04:05-03:00",
  "pedido": {
    "order_nsu": "SF-20261202-a68b552a",
    "origem": "site",
    "itens": [{ "produto_id": "conjunto-aliny", "variacao": "Único", "qtd": 2, "unit_centavos": 3999 }],
    "frete_centavos": 690,
    "total_centavos": 13187,
    "cliente": { "nome": "...", "whatsapp": "5591..." },
    "entrega": { "tipo": "entrega", "regiao": "Belém", "bairro": "Marco", "endereco": "...", "numero": "...", "cep": "..." },
    "pagamento": { "metodo": "pix", "parcelas": 1, "transaction_nsu": "...", "slug": "...", "comprovante_url": "https://..." }
  }
}
```

- Valores em **centavos** (inteiros). Datas com o fuso de Belém (`-03:00`).
- `variacao` é o texto do tamanho (e cor, quando houver), como o site já manda hoje (`"Único"`, `"M"`).
- `order_nsu` é o mesmo número usado na InfinitePay.

### Garantias

- **Idempotência**: todo evento tem `id` único e é gravado em `eventos_integracao`. Evento repetido não faz nada de novo. O pedido é encontrado pelo `order_nsu` (único).
- **Pago sem criado**: se `pedido.pago` chegar antes (ou sem) o `pedido.criado`, o painel cria o pedido a partir do `pago`.
- **Painel fora do ar**: o site guarda o evento numa fila (Cloudflare Queues ou uma tabela de pendentes) e tenta de novo.
- **Checkout abandonado**: pedido do site `aguardando` há mais de 1 hora entra na lista "não concluídos" para a dona chamar a cliente.

## Catálogo (painel → site)

| Rota | O que devolve |
|---|---|
| `GET /interno/catalogo` | produtos ativos, preços, fotos, variações e disponibilidade |
| `GET /interno/frete` | bairros, distância e frete |

- O site guarda a resposta em cache por 60 a 300 segundos (Cache API).
- **Plano B**: se o painel não responder, o site usa a última versão guardada ou o `produtos.js`.
- O site mostra "esgotado" e o servidor do site confere o estoque no checkout.
- **Migração em duas etapas**: primeiro o painel importa o `produtos.js` (F1) e fica sincronizado; depois o site passa a ler do painel e o `produtos.js` vira só plano B (F5).
