// Pedidos do site entrando no painel (F4): POST /interno/eventos, com o Worker de verdade.
import { beforeEach, describe, expect, it } from "vitest";
import app from "../src/worker/index";
import { criarBancoLocal } from "./ajuda/d1-local.mjs";
import { hojeBelem } from "../src/compartilhado/datas";

const TOKEN = "token-de-teste-bem-comprido-0123456789";
const NSU = "SF-20261212-a68b552a";
let db: D1Database;
let env: Env;

beforeEach(async () => {
  db = criarBancoLocal();
  await db.prepare("INSERT INTO usuarios (email, nome, perfil) VALUES ('dona@exemplo.com', 'Dona (exemplo)', 'dona')").run();
  // Exemplo: só camiseta P e M contadas (5 e 2 peças); a G continua "não contada".
  await db.prepare("UPDATE variacoes SET estoque = CASE tamanho WHEN 'P' THEN 5 WHEN 'M' THEN 2 END WHERE produto_id = 'camiseta-dryfit' AND tamanho IN ('P', 'M')").run();
  env = {
    DB: db, ASSETS: { fetch: async () => new Response("app") } as unknown as Fetcher,
    ACCESS_EQUIPE: "", ACCESS_AUD: "", AMBIENTE: "desenvolvimento", DEV_USUARIO_EMAIL: "dona@exemplo.com",
    INTEGRACAO_TOKEN: TOKEN,
  };
});

type R = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
let contador = 0;

/** Evento no formato de docs/integracao.md (dados de exemplo). */
function evento(tipo: string, extra: { pedido?: R; id?: string; ocorrido_em?: string } = {}): R {
  return {
    id: extra.id ?? `evt_exemplo_${++contador}`,
    tipo,
    ocorrido_em: extra.ocorrido_em ?? "2026-12-12T10:04:05-03:00",
    pedido: {
      order_nsu: NSU,
      origem: "site",
      itens: [
        { produto_id: "camiseta-dryfit", nome: "Camiseta Dryfit", variacao: "P", qtd: 2, unit_centavos: 5499 },
        { produto_id: "camiseta-dryfit", nome: "Camiseta Dryfit", variacao: "G", qtd: 1, unit_centavos: 5499 },
      ],
      frete_centavos: 690,
      total_centavos: 17187,
      cliente: { nome: "Cliente Exemplo", whatsapp: "(91) 90000-0001" },
      entrega: { tipo: "entrega", regiao: "Belém", bairro: "marco", endereco: "Rua Exemplo", numero: "10", cep: "66000-000" },
      pagamento: tipo === "pedido.criado" ? undefined : { metodo: "pix", parcelas: 1, transaction_nsu: "tx-exemplo", slug: "slug-exemplo" },
      ...extra.pedido,
    },
  };
}

async function enviar(corpo: unknown, token: string | null = TOKEN): Promise<{ status: number; dados: R }> {
  const headers: Record<string, string> = { "content-type": "application/json" };
  if (token) headers.Authorization = `Bearer ${token}`;
  const r = await app.fetch(new Request("https://painel/interno/eventos", { method: "POST", headers, body: typeof corpo === "string" ? corpo : JSON.stringify(corpo) }), env);
  return { status: r.status, dados: (await r.json()) as R };
}
async function api(caminho: string, metodo = "GET", corpo?: unknown): Promise<R> {
  const init: RequestInit = corpo ? { method: metodo, headers: { "content-type": "application/json" }, body: JSON.stringify(corpo) } : { method: metodo };
  return (await app.fetch(new Request(`http://localhost/api${caminho}`, init), env)).json() as Promise<R>;
}
const estoque = (tamanho: string) =>
  db.prepare("SELECT estoque FROM variacoes WHERE produto_id = 'camiseta-dryfit' AND tamanho = ?").bind(tamanho).first<number | null>("estoque");
const pedido = () => db.prepare("SELECT * FROM pedidos WHERE order_nsu = ?").bind(NSU).first<R>();

describe("segurança e formato", () => {
  it("sem token ou com token errado: 401 e nada gravado", async () => {
    expect((await enviar(evento("pedido.criado"), null)).status).toBe(401);
    expect((await enviar(evento("pedido.criado"), "errado")).status).toBe(401);
    expect(await pedido()).toBeNull();
  });

  it("evento fora do formato: 400 com o campo que faltou", async () => {
    const r = await enviar({ ...evento("pedido.criado"), tipo: "pedido.inventado" });
    expect(r.status).toBe(400);
    expect(r.dados.erro).toContain("tipo");
    expect((await enviar("não é json")).status).toBe(400);
    const semItens = evento("pedido.criado", { pedido: { itens: [] } });
    expect((await enviar(semItens)).dados.erro).toContain("Pedido sem itens");
  });
});

describe("pedido.criado", () => {
  it("cria o pedido esperando pagamento, com cliente, bairro e entrega; não mexe no estoque", async () => {
    const r = await enviar(evento("pedido.criado"));
    expect(r.status).toBe(200);
    expect(r.dados).toMatchObject({ ok: true, resultado: "feito" });
    const p = (await pedido())!;
    expect(p).toMatchObject({
      origem: "site", status_pagamento: "aguardando", status_logistica: "novo", data_venda: "2026-12-12",
      subtotal_centavos: 16497, frete_centavos: 690, total_centavos: 17187, acrescimo_centavos: 0,
      entrega_tipo: "entrega", regiao: "Belém", bairro: "Marco", bairro_id: 6, criado_por: "site",
    });
    const c = await db.prepare("SELECT nome, whatsapp, bairro_id FROM clientes WHERE id = ?").bind(p.cliente_id).first();
    expect(c).toEqual({ nome: "Cliente Exemplo", whatsapp: "5591900000001", bairro_id: 6 });
    const itens = (await db.prepare("SELECT variacao_snapshot, qtd, custo_unit_centavos FROM pedido_itens WHERE pedido_id = ? ORDER BY id").bind(p.id).all()).results;
    expect(itens.map((i) => i.variacao_snapshot)).toEqual(["P", "G"]);
    expect(await db.prepare("SELECT COUNT(*) AS n FROM entregas WHERE pedido_id = ?").bind(p.id).first("n")).toBe(1);
    expect(await estoque("P")).toBe(5);
    expect(await db.prepare("SELECT COUNT(*) AS n FROM pagamentos").first("n")).toBe(0);
  });

  it("pedido do site esperando pagamento não conta como venda nem aparece nas entregas", async () => {
    await enviar(evento("pedido.criado"));
    const resumo = await api("/resumo?mes=2026-12");
    expect(resumo.atual.vendidoCentavos).toBe(0);
    expect(resumo.atual.pedidos).toBe(0);
    expect(resumo.entregas.total).toBe(0);
    expect(await api("/entregas")).toHaveLength(0);
    expect(await api("/pedidos")).toHaveLength(0);
    const naoConcluidos = await api("/pedidos?situacao=nao_concluidos");
    expect(naoConcluidos).toHaveLength(1);
    expect(naoConcluidos[0]).toMatchObject({ order_nsu: NSU, origem: "site", cliente_nome: "Cliente Exemplo" });
  });

  it("o mesmo evento duas vezes: a segunda não faz nada", async () => {
    const e = evento("pedido.criado");
    await enviar(e);
    const r = await enviar(e);
    expect(r.dados.resultado).toBe("repetido");
    expect(await db.prepare("SELECT COUNT(*) AS n FROM pedidos").first("n")).toBe(1);
    expect(await db.prepare("SELECT COUNT(*) AS n FROM clientes").first("n")).toBe(1);
  });

  it("cliente que já comprou é achada pelo WhatsApp", async () => {
    await db.prepare("INSERT INTO clientes (nome, whatsapp) VALUES ('Cliente Antiga (exemplo)', '5591900000001')").run();
    await enviar(evento("pedido.criado"));
    expect(await db.prepare("SELECT COUNT(*) AS n FROM clientes").first("n")).toBe(1);
    expect((await pedido())!.cliente_id).toBe(1);
  });

  it("produto que o painel não conhece entra pelo nome, sem baixar estoque", async () => {
    await enviar(evento("pedido.criado", { pedido: { itens: [{ produto_id: "peca-nova", nome: "Peça nova (exemplo)", variacao: "M", qtd: 1, unit_centavos: 1000 }], frete_centavos: 0, total_centavos: 1000 } }));
    const i = await db.prepare("SELECT produto_id, variacao_id, nome_snapshot, variacao_snapshot FROM pedido_itens").first();
    expect(i).toEqual({ produto_id: null, variacao_id: null, nome_snapshot: "Peça nova (exemplo)", variacao_snapshot: "M" });
  });
});

describe("pedido.pago", () => {
  it("marca como pago, grava o pagamento online e baixa só os tamanhos contados", async () => {
    await db.prepare("UPDATE configuracoes SET valor = '{\"pix\":50,\"dinheiro\":0,\"debito\":null,\"credito\":null}' WHERE chave = 'taxas_pagamento'").run();
    await enviar(evento("pedido.criado"));
    const r = await enviar(evento("pedido.pago", { ocorrido_em: "2026-12-12T10:09:00-03:00" }));
    expect(r.dados.resultado).toBe("feito");
    const p = (await pedido())!;
    expect(p).toMatchObject({ status_pagamento: "pago", pago_em: "2026-12-12T13:09:00.000Z", taxa_pagamento_centavos: 86 });
    const g = await db.prepare("SELECT metodo, canal, valor_bruto_centavos, taxa_centavos, valor_liquido_centavos, transaction_nsu, status FROM pagamentos").first();
    expect(g).toEqual({ metodo: "pix", canal: "infinitepay", valor_bruto_centavos: 17187, taxa_centavos: 86, valor_liquido_centavos: 17101, transaction_nsu: "tx-exemplo", status: "pago" });
    expect(await estoque("P")).toBe(3);
    expect(await estoque("G")).toBeNull();
    const resumo = await api("/resumo?mes=2026-12");
    expect(resumo.atual.vendidoCentavos).toBe(17187);
    expect(resumo.entregas.total).toBe(1);
    expect(await api("/pedidos")).toHaveLength(1);
  });

  it("webhook e volta da cliente confirmando ao mesmo tempo: baixa o estoque uma vez só", async () => {
    await enviar(evento("pedido.criado"));
    const [a, b] = await Promise.all([enviar(evento("pedido.pago")), enviar(evento("pedido.pago"))]);
    expect([a.dados.resultado, b.dados.resultado].sort()).toEqual(["feito", "ignorado"]);
    expect(await estoque("P")).toBe(3);
    expect(await db.prepare("SELECT COUNT(*) AS n FROM pagamentos").first("n")).toBe(1);
    expect(await db.prepare("SELECT COUNT(*) AS n FROM movimentos_estoque").first("n")).toBe(1);
  });

  it("pago sem criado: cria o pedido já pago", async () => {
    const r = await enviar(evento("pedido.pago"));
    expect(r.dados.resultado).toBe("feito");
    expect((await pedido())!.status_pagamento).toBe("pago");
    expect(await estoque("P")).toBe(3);
    // O "criado" que chega atrasado não muda nada.
    expect((await enviar(evento("pedido.criado"))).dados.resultado).toBe("ignorado");
    expect((await pedido())!.status_pagamento).toBe("pago");
  });

  it("cartão com acréscimo: o total pago fica no pedido e a diferença vira acréscimo", async () => {
    await enviar(evento("pedido.criado"));
    await enviar(evento("pedido.pago", { pedido: { total_centavos: 17943, pagamento: { metodo: "credito", parcelas: 3 } } }));
    const p = (await pedido())!;
    expect(p).toMatchObject({ total_centavos: 17943, acrescimo_centavos: 756, desconto_centavos: 0 });
    expect(await db.prepare("SELECT metodo, parcelas FROM pagamentos").first()).toEqual({ metodo: "credito", parcelas: 3 });
  });

  it("o mês conta o pedido no dia em que foi criado no site, no fuso de Belém", async () => {
    await enviar(evento("pedido.pago", { ocorrido_em: "2026-12-12T23:30:00-03:00" }));
    expect((await pedido())!.data_venda).toBe("2026-12-12");
  });
});

describe("eventos curtos (só número e pagamento)", () => {
  const curto = (tipo: string, pedido: R = {}) => ({ id: `evt_curto_${++contador}`, tipo, ocorrido_em: "2026-12-12T10:20:00-03:00", pedido: { order_nsu: NSU, ...pedido } });

  it("'pago' só com o número e o valor pago, depois do 'criado'", async () => {
    await enviar(evento("pedido.criado"));
    const r = await enviar(curto("pedido.pago", { total_centavos: 17187, pagamento: { metodo: "pix", transaction_nsu: "tx-curto" } }));
    expect(r.dados.resultado).toBe("feito");
    expect((await pedido())!).toMatchObject({ status_pagamento: "pago", total_centavos: 17187 });
    expect(await estoque("P")).toBe(3);
  });

  it("'pago' sem valor mantém o total do pedido", async () => {
    await enviar(evento("pedido.criado"));
    await enviar(curto("pedido.pago"));
    expect((await pedido())!.total_centavos).toBe(17187);
    expect(await db.prepare("SELECT valor_bruto_centavos FROM pagamentos").first("valor_bruto_centavos")).toBe(17187);
  });

  it("'pago' curto de um pedido que ainda não chegou: 404 para o site mandar o 'criado' antes", async () => {
    const e = curto("pedido.pago");
    const r = await enviar(e);
    expect(r.status).toBe(404);
    expect(await pedido()).toBeNull();
    // Depois que o "criado" chega, o mesmo evento passa.
    await enviar(evento("pedido.criado"));
    expect((await enviar(e)).dados.resultado).toBe("feito");
  });

  it("'criado' sem itens, ou itens sem cliente: 400", async () => {
    expect((await enviar(curto("pedido.criado"))).status).toBe(400);
    const r = await enviar(curto("pedido.pago", { itens: [{ produto_id: "camiseta-dryfit", variacao: "P", qtd: 1, unit_centavos: 5499 }] }));
    expect(r.status).toBe(400);
    expect(r.dados.erro).toContain("cliente");
  });
});

describe("a dona mexendo no pedido do site", () => {
  it("'Pagou por fora' (Pix no WhatsApp) baixa o estoque uma vez; o 'pago' do site depois não repete", async () => {
    await enviar(evento("pedido.criado"));
    const id = (await pedido())!.id;
    await api(`/pedidos/${id}/status`, "POST", { pago: true });
    expect(await estoque("P")).toBe(3);
    expect((await enviar(evento("pedido.pago"))).dados.resultado).toBe("ignorado");
    expect(await estoque("P")).toBe(3);
  });

  it("'Desistiu' cancela o não concluído sem mexer no estoque", async () => {
    await enviar(evento("pedido.criado"));
    const id = (await pedido())!.id;
    await api(`/pedidos/${id}/cancelar`, "POST", { motivo: "Cliente não concluiu o pagamento no site." });
    expect((await pedido())!.status_pagamento).toBe("cancelado");
    expect(await estoque("P")).toBe(5);
  });

  it("o detalhe do pedido mostra o pagamento feito no site", async () => {
    await enviar(evento("pedido.pago", { pedido: { pagamento: { metodo: "credito", parcelas: 2, comprovante_url: "https://exemplo.com/comprovante" } } }));
    const d = await api(`/pedidos/${(await pedido())!.id}`);
    expect(d.pagamento).toEqual({ canal: "infinitepay", parcelas: 2, transaction_nsu: null, comprovante_url: "https://exemplo.com/comprovante" });
    expect(d.metodo).toBe("credito");
  });
});

describe("pedido.estornado e pedido.cancelado", () => {
  it("estorno depois de pago: devolve ao estoque e sai das vendas", async () => {
    await enviar(evento("pedido.pago"));
    const r = await enviar(evento("pedido.estornado"));
    expect(r.dados.resultado).toBe("feito");
    const p = (await pedido())!;
    expect(p).toMatchObject({ status_pagamento: "estornado", status_logistica: "cancelado" });
    expect(await estoque("P")).toBe(5);
    expect(await db.prepare("SELECT status FROM pagamentos").first("status")).toBe("estornado");
    expect((await api("/resumo?mes=2026-12")).atual.vendidoCentavos).toBe(0);
    expect((await enviar(evento("pedido.estornado"))).dados.resultado).toBe("ignorado");
    expect(await estoque("P")).toBe(5);
  });

  it("cancelado antes de pagar: sai dos não concluídos sem mexer no estoque", async () => {
    await enviar(evento("pedido.criado"));
    await enviar(evento("pedido.cancelado"));
    expect((await pedido())!).toMatchObject({ status_pagamento: "cancelado", status_logistica: "cancelado" });
    expect(await api("/pedidos?situacao=nao_concluidos")).toHaveLength(0);
    expect(await estoque("P")).toBe(5);
  });

  it("pagamento que chega depois do cancelamento reabre o pedido como pago", async () => {
    await enviar(evento("pedido.criado"));
    await enviar(evento("pedido.cancelado"));
    await enviar(evento("pedido.pago"));
    expect((await pedido())!).toMatchObject({ status_pagamento: "pago", status_logistica: "novo", cancelado_em: null });
    expect(await estoque("P")).toBe(3);
  });

  it("cancelamento de um pedido que o painel não conhece é ignorado", async () => {
    const r = await enviar(evento("pedido.cancelado"));
    expect(r.status).toBe(200);
    expect(r.dados.resultado).toBe("ignorado");
    expect(await pedido()).toBeNull();
  });
});

describe("registro e auditoria", () => {
  it("cada evento fica guardado e cada mudança vai para o histórico do pedido como 'site'", async () => {
    await enviar(evento("pedido.criado"));
    await enviar(evento("pedido.pago"));
    expect(await db.prepare("SELECT COUNT(*) AS n FROM eventos_integracao WHERE processado_em IS NOT NULL AND erro IS NULL").first("n")).toBe(2);
    const p = (await pedido())!;
    const d = await api(`/pedidos/${p.id}`);
    expect(d.historico.map((h: R) => [h.acao, h.usuario_email])).toEqual([
      ["site.pedido_criado", "site"],
      ["site.pedido_pago", "site"],
    ]);
  });

  it("número de pedido que já é de uma venda do balcão: 409 e o erro fica guardado", async () => {
    await db.prepare(`INSERT INTO pedidos (order_nsu, origem, data_venda, criado_por) VALUES (?, 'loja', ?, 'dona@exemplo.com')`).bind(NSU, hojeBelem()).run();
    const e = evento("pedido.pago");
    const r = await enviar(e);
    expect(r.status).toBe(409);
    expect(await db.prepare("SELECT erro FROM eventos_integracao WHERE id = ?").bind(e.id).first("erro")).toContain("não é do site");
  });
});
