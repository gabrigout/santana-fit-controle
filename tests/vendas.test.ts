// Vendas manuais, pedidos, clientes, entregas e lançamentos (F2), com o Worker de verdade.
import { beforeEach, describe, expect, it } from "vitest";
import app from "../src/worker/index";
import { criarBancoLocal } from "./ajuda/d1-local.mjs";
import { hojeBelem } from "../src/compartilhado/datas";

let db: D1Database;
let env: Env;

beforeEach(async () => {
  db = criarBancoLocal();
  await db.prepare("INSERT INTO usuarios (email, nome, perfil) VALUES ('dona@exemplo.com', 'Dona (exemplo)', 'dona')").run();
  env = {
    DB: db, ASSETS: { fetch: async () => new Response("app") } as unknown as Fetcher,
    ACCESS_EQUIPE: "", ACCESS_AUD: "", AMBIENTE: "desenvolvimento", DEV_USUARIO_EMAIL: "dona@exemplo.com",
  };
});

type R = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
async function api(metodo: string, caminho: string, corpo?: unknown): Promise<{ status: number; dados: R }> {
  const r = await app.fetch(
    new Request(`http://localhost/api${caminho}`, { method: metodo, headers: corpo ? { "content-type": "application/json" } : {}, body: corpo ? JSON.stringify(corpo) : undefined }),
    env,
  );
  return { status: r.status, dados: (await r.json()) as R };
}
const vid = async (produto: string, tamanho = "Único") =>
  (await db.prepare("SELECT id FROM variacoes WHERE produto_id = ? AND tamanho = ?").bind(produto, tamanho).first<number>("id"))!;
const estoque = async (id: number) => db.prepare("SELECT estoque FROM variacoes WHERE id = ?").bind(id).first<number | null>("estoque");
const balcao = (linhas: unknown[], extra: R = {}) => ({
  origem: "loja", cliente: null, linhas, desconto_centavos: 0, pagamento: "pix", pago: true, entrega: { tipo: "levou" }, ...extra,
});

describe("dados para vender", () => {
  it("traz produtos com tamanhos, bairros e regras", async () => {
    const { dados } = await api("GET", "/venda/dados");
    expect(dados.produtos).toHaveLength(26);
    expect(dados.bairros).toHaveLength(89);
    expect(dados.regras).toEqual({ atacadoMinimo: 3, acrescimoCartao: { credito: 1000, debito: 500 } });
  });
});

describe("nova venda", () => {
  it("venda de balcão: Pix, pago, cliente levou na hora", async () => {
    const r = await api("POST", "/vendas", balcao([{ variacao_id: await vid("conjunto-aliny"), qtd: 2 }]));
    expect(r.status).toBe(201);
    expect(r.dados.total_centavos).toBe(8998);
    expect(r.dados.order_nsu).toMatch(new RegExp(`^SF-${hojeBelem().replace(/-/g, "")}-[0-9a-f]{8}$`));
    const p = await db.prepare("SELECT origem, status_pagamento, status_logistica, entrega_tipo, preco_tipo, data_venda FROM pedidos WHERE id = ?").bind(r.dados.id).first();
    expect(p).toEqual({ origem: "loja", status_pagamento: "pago", status_logistica: "retirado", entrega_tipo: "retirada", preco_tipo: "varejo", data_venda: hojeBelem() });
    const resumo = await api("GET", "/resumo");
    expect(resumo.dados.atual.vendidoCentavos).toBe(8998);
    expect(resumo.dados.atual.recebidoCentavos).toBe(8998);
  });

  it("atacado com 3 peças e crédito +10%: o servidor calcula, não o navegador", async () => {
    const r = await api("POST", "/vendas", balcao([{ variacao_id: await vid("conjunto-aliny"), qtd: 2 }, { variacao_id: await vid("top-cynthia"), qtd: 1 }], { pagamento: "credito" }));
    const itens = 3999 * 2 + 3499;
    expect(r.dados.total_centavos).toBe(itens + Math.round(itens * 0.1));
    const pg = await db.prepare("SELECT metodo, valor_bruto_centavos, status FROM pagamentos WHERE pedido_id = ?").bind(r.dados.id).first();
    expect(pg).toEqual({ metodo: "credito", valor_bruto_centavos: r.dados.total_centavos, status: "pago" });
  });

  it("preço mudado à mão exige motivo e fica registrado", async () => {
    const v = await vid("conjunto-aliny");
    expect((await api("POST", "/vendas", balcao([{ variacao_id: v, qtd: 1, unit_manual_centavos: 4000 }]))).dados.erro).toMatch(/motivo/);
    const r = await api("POST", "/vendas", balcao([{ variacao_id: v, qtd: 1, unit_manual_centavos: 4000, motivo: "Cliente fiel" }]));
    expect(r.dados.total_centavos).toBe(4000);
    expect(await db.prepare("SELECT ajuste_motivo FROM pedido_itens WHERE pedido_id = ?").bind(r.dados.id).first("ajuste_motivo")).toBe("Cliente fiel");
  });

  it("estoque menor que a venda: avisa, e com confirmação vende e fica negativo", async () => {
    const v = await vid("camiseta-dryfit", "M");
    await api("POST", `/variacoes/${v}/movimentos`, { tipo: "contagem", novo: 1 });
    const aviso = await api("POST", "/vendas", balcao([{ variacao_id: v, qtd: 2 }]));
    expect(aviso.status).toBe(409);
    expect(aviso.dados.estoque_curto).toEqual([{ variacao_id: v, nome: "Camiseta Dryfit", variacao: "M", tem: 1, pediu: 2 }]);
    const ok = await api("POST", "/vendas", balcao([{ variacao_id: v, qtd: 2 }], { confirmar_estoque: true }));
    expect(ok.status).toBe(201);
    expect(await estoque(v)).toBe(-1);
    expect(await db.prepare("SELECT tipo, qtd FROM movimentos_estoque WHERE variacao_id = ? ORDER BY id DESC LIMIT 1").bind(v).first()).toEqual({ tipo: "venda", qtd: -2 });
  });

  it("tamanho ainda não contado: vende sem mexer no estoque", async () => {
    const v = await vid("camiseta-dryfit", "P");
    expect((await api("POST", "/vendas", balcao([{ variacao_id: v, qtd: 1 }]))).status).toBe(201);
    expect(await estoque(v)).toBeNull();
    expect(await db.prepare("SELECT COUNT(*) AS n FROM movimentos_estoque WHERE variacao_id = ?").bind(v).first("n")).toBe(0);
  });

  it("entrega: frete pela tabela do bairro; a combinar exige valor", async () => {
    const marco = await db.prepare("SELECT id FROM bairros WHERE nome = 'Marco'").first<number>("id");
    const r = await api("POST", "/vendas", balcao([{ variacao_id: await vid("conjunto-aliny"), qtd: 1 }], {
      origem: "whatsapp", pago: false, cliente: { nome: "Cliente Exemplo", whatsapp: "(91) 90000-0001" },
      entrega: { tipo: "entrega", bairro_id: marco, endereco: "Rua de Exemplo", numero: "10" },
    }));
    expect(r.status).toBe(201);
    expect(r.dados.total_centavos).toBe(4499 + 690);
    const entregas = await api("GET", "/entregas");
    expect(entregas.dados.map((e: R) => e.bairro)).toContain("Marco");

    const vila = await db.prepare("SELECT id FROM bairros WHERE nome = 'Vila'").first<number>("id");
    const semValor = await api("POST", "/vendas", balcao([{ variacao_id: await vid("conjunto-aliny"), qtd: 1 }], { entrega: { tipo: "entrega", bairro_id: vila } }));
    expect(semValor.dados.erro).toMatch(/a combinar/);
    const comValor = await api("POST", "/vendas", balcao([{ variacao_id: await vid("conjunto-aliny"), qtd: 1 }], { entrega: { tipo: "entrega", bairro_id: vila, frete_manual_centavos: 5000 } }));
    expect(comValor.dados.total_centavos).toBe(4499 + 5000);
  });

  it("cliente nova pelo WhatsApp é cadastrada; na próxima venda é reconhecida", async () => {
    const v = await vid("conjunto-aliny");
    await api("POST", "/vendas", balcao([{ variacao_id: v, qtd: 1 }], { cliente: { nome: "Cliente Exemplo", whatsapp: "91 90000-0002" } }));
    await api("POST", "/vendas", balcao([{ variacao_id: v, qtd: 1 }], { cliente: { nome: "Outro nome", whatsapp: "(91) 90000-0002" } }));
    const { dados } = await api("GET", "/clientes?busca=90000-0002");
    expect(dados).toHaveLength(1);
    expect(dados[0]).toMatchObject({ nome: "Cliente Exemplo", whatsapp: "5591900000002", pedidos: 2, total_centavos: 8998 });
  });

  it("recusa venda vazia, data no futuro e produto fora de venda", async () => {
    expect((await api("POST", "/vendas", balcao([]))).dados.erro).toBe("Escolha pelo menos um produto.");
    expect((await api("POST", "/vendas", balcao([{ variacao_id: await vid("conjunto-aliny"), qtd: 1 }], { data: "2999-01-01" }))).status).toBe(400);
    await db.prepare("UPDATE produtos SET ativo = 0 WHERE id = 'conjunto-aliny'").run();
    expect((await api("POST", "/vendas", balcao([{ variacao_id: await vid("conjunto-aliny"), qtd: 1 }]))).status).toBe(400);
  });
});

describe("pedidos", () => {
  async function pedidoDeEntrega() {
    const marco = await db.prepare("SELECT id FROM bairros WHERE nome = 'Marco'").first<number>("id");
    const v = await vid("camiseta-dryfit", "G");
    await api("POST", `/variacoes/${v}/movimentos`, { tipo: "contagem", novo: 5 });
    const r = await api("POST", "/vendas", balcao([{ variacao_id: v, qtd: 2 }], { pago: false, entrega: { tipo: "entrega", bairro_id: marco } }));
    return { id: r.dados.id as number, v };
  }

  it("andamento: separar → pronto → saiu → entregue, e recebi o pagamento", async () => {
    const { id } = await pedidoDeEntrega();
    expect((await api("GET", "/pedidos")).dados.map((p: R) => p.id)).toContain(id);
    for (const passo of ["pronto", "saiu_entrega", "entregue"]) {
      expect((await api("POST", `/pedidos/${id}/status`, { logistica: passo })).status).toBe(200);
    }
    // entregue mas não pago: continua em andamento
    expect((await api("GET", "/pedidos")).dados.map((p: R) => p.id)).toContain(id);
    const pago = await api("POST", `/pedidos/${id}/status`, { pago: true });
    expect(pago.dados.mensagem).toBe("Pagamento recebido.");
    expect((await api("GET", "/pedidos")).dados.map((p: R) => p.id)).not.toContain(id);
    // desfazer o "recebi"
    await api("POST", `/desfazer/${pago.dados.auditoria_id}`);
    expect(await db.prepare("SELECT status_pagamento FROM pedidos WHERE id = ?").bind(id).first("status_pagamento")).toBe("aguardando");
    expect(await db.prepare("SELECT status FROM pagamentos WHERE pedido_id = ?").bind(id).first("status")).toBe("aguardando");
  });

  it("cancelar devolve as peças ao estoque e não conta mais como venda", async () => {
    const { id, v } = await pedidoDeEntrega();
    expect(await estoque(v)).toBe(3);
    const r = await api("POST", `/pedidos/${id}/cancelar`, { motivo: "Cliente desistiu" });
    expect(r.dados.mensagem).toMatch(/2 peças voltaram ao estoque/);
    expect(await estoque(v)).toBe(5);
    expect((await api("GET", "/resumo")).dados.atual.pedidos).toBe(0);
    expect((await api("POST", `/pedidos/${id}/cancelar`, { motivo: "De novo" })).status).toBe(409);
    expect((await api("POST", `/pedidos/${id}/status`, { pago: true })).status).toBe(409);
  });

  it("detalhe traz itens, entrega e histórico; custo do motoboy", async () => {
    const { id } = await pedidoDeEntrega();
    await api("PATCH", `/pedidos/${id}/entrega`, { motoboy: "Motoboy exemplo", custo_motoboy_centavos: 800 });
    const { dados } = await api("GET", `/pedidos/${id}`);
    expect(dados.itens_lista).toHaveLength(1);
    expect(dados.entrega).toMatchObject({ motoboy: "Motoboy exemplo", custo_motoboy_centavos: 800 });
    expect(dados.historico.map((h: R) => h.acao)).toEqual(["pedido.criou", "entrega.alterou"]);
  });

  it("lançamentos do mês listam as vendas", async () => {
    await api("POST", "/vendas", balcao([{ variacao_id: await vid("conjunto-aliny"), qtd: 1 }]));
    const { dados } = await api("GET", "/lancamentos");
    expect(dados).toHaveLength(1);
    expect(dados[0]).toMatchObject({ tipo: "venda", valor_centavos: 4499, situacao: "pago", cancelado: false });
  });
});

describe("resumo dos itens", () => {
  it("produto sem tamanho não ganha parênteses vazios", async () => {
    const v = await vid("body-splash-belkit", "");
    await api("POST", "/vendas", balcao([{ variacao_id: v, qtd: 1 }, { variacao_id: await vid("camiseta-dryfit", "M"), qtd: 1 }]));
    await db.prepare("UPDATE pedido_itens SET variacao_snapshot = '' WHERE variacao_snapshot IS NULL").run();
    const { dados } = await api("GET", "/pedidos?situacao=todos");
    expect(dados[0].itens).toBe("1× Body Splash belkit ousadia, 1× Camiseta Dryfit (M)");
  });
});
