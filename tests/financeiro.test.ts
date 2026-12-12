// Despesas, contas a pagar, taxas da maquininha e financeiro do mês (F3), com o Worker de verdade.
import { beforeEach, describe, expect, it } from "vitest";
import app from "../src/worker/index";
import { criarBancoLocal } from "./ajuda/d1-local.mjs";
import { hojeBelem, mesAnterior, mesAtualBelem } from "../src/compartilhado/datas";
import { calcularTaxa, diasDoMes, lerTaxas, montarDemonstrativo, situacaoConta, TAXAS_VAZIAS } from "../src/compartilhado/financeiro";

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
const despesa = (extra: R = {}) => ({ categoria: "embalagem", descricao: "Sacolas (exemplo)", valor_centavos: 4500, pago: true, ...extra });
const hoje = hojeBelem();

describe("regras do financeiro", () => {
  it("taxa = total × pontos-base; taxa não informada conta zero", () => {
    const taxas = { ...TAXAS_VAZIAS, credito: 450 };
    expect(calcularTaxa(10000, "credito", taxas)).toBe(450);
    expect(calcularTaxa(9999, "credito", taxas)).toBe(450);
    expect(calcularTaxa(10000, "pix", taxas)).toBe(0);
  });

  it("lê taxas guardadas, mesmo com chave faltando ou valor estranho", () => {
    expect(lerTaxas('{"pix":99,"credito":"x"}')).toEqual({ pix: 99, dinheiro: 0, debito: null, credito: null });
    expect(lerTaxas("não é json")).toEqual(TAXAS_VAZIAS);
  });

  it("lucro bruto, lucro do mês e caixa: compra de mercadoria não conta duas vezes", () => {
    const d = montarDemonstrativo({
      vendasCentavos: 100000, pedidos: 10, custoPecasCentavos: 40000, pecasSemCusto: 0, taxasCentavos: 2000,
      motoboyCentavos: 3000, entregasSemCusto: 0, despesasPorCategoria: { mercadoria: 50000, anuncios: 5000, embalagem: 2000 },
      recebidoCentavos: 90000, despesasPagasCentavos: 57000,
    });
    expect(d.lucroBrutoCentavos).toBe(55000);
    expect(d.margemBruta).toBeCloseTo(0.55);
    expect(d.despesasLojaCentavos).toBe(7000);
    expect(d.comprasMercadoriaCentavos).toBe(50000);
    expect(d.lucroCentavos).toBe(48000);
    expect(d.caixaCentavos).toBe(33000);
  });

  it("dias do mês: até hoje no mês atual, todos nos meses passados, nenhum no futuro", () => {
    expect(diasDoMes("2026-12", "2026-12-12", [])).toHaveLength(12);
    expect(diasDoMes("2026-11", "2026-12-12", [])).toHaveLength(30);
    expect(diasDoMes("2027-01", "2026-12-12", [])).toHaveLength(0);
    expect(diasDoMes("2028-02", "2028-03-01", [{ dia: "2028-02-29", vendasCentavos: 5, despesasCentavos: 0 }]).at(-1)).toEqual({ dia: "2028-02-29", vendasCentavos: 5, despesasCentavos: 0 });
  });

  it("situação da conta", () => {
    expect(situacaoConta({ pago: 0, vencimento: "2026-12-10", cancelado_em: null }, "2026-12-12")).toBe("atrasada");
    expect(situacaoConta({ pago: 0, vencimento: "2026-12-12", cancelado_em: null }, "2026-12-12")).toBe("hoje");
    expect(situacaoConta({ pago: 0, vencimento: null, cancelado_em: null }, "2026-12-12")).toBe("a_vencer");
    expect(situacaoConta({ pago: 1, vencimento: null, cancelado_em: null }, "2026-12-12")).toBe("paga");
  });
});

describe("taxas da maquininha", () => {
  it("começam sem valor: nada é inventado", async () => {
    const { dados } = await api("GET", "/financeiro/taxas");
    expect(dados).toEqual({ pix: null, dinheiro: 0, debito: null, credito: null });
  });

  it("salvar, auditar e desfazer", async () => {
    const r = await api("PUT", "/financeiro/taxas", { pix: 0, dinheiro: 0, debito: 150, credito: 450 });
    expect(r.status).toBe(200);
    expect((await api("GET", "/financeiro/taxas")).dados.credito).toBe(450);
    await api("POST", `/desfazer/${r.dados.auditoria_id}`);
    expect((await api("GET", "/financeiro/taxas")).dados).toEqual({ pix: null, dinheiro: 0, debito: null, credito: null });
  });

  it("recusa taxa negativa ou absurda", async () => {
    expect((await api("PUT", "/financeiro/taxas", { pix: -1, dinheiro: 0, debito: 0, credito: 0 })).status).toBe(400);
    expect((await api("PUT", "/financeiro/taxas", { pix: 0, dinheiro: 0, debito: 0, credito: 5000 })).status).toBe(400);
  });

  it("cada venda guarda a taxa do dia; mudar a taxa depois não mexe na venda antiga", async () => {
    await api("PUT", "/financeiro/taxas", { pix: 0, dinheiro: 0, debito: 150, credito: 450 });
    const v = await api("POST", "/vendas", balcao([{ variacao_id: await vid("conjunto-aliny"), qtd: 1 }], { pagamento: "credito" }));
    const total = v.dados.total_centavos as number; // 4499 + 10% = 4949
    const p = await db.prepare("SELECT taxa_pagamento_centavos AS t FROM pedidos WHERE id = ?").bind(v.dados.id).first<number>("t");
    expect(p).toBe(Math.round(total * 0.045));
    const pg = await db.prepare("SELECT taxa_centavos, valor_liquido_centavos FROM pagamentos WHERE pedido_id = ?").bind(v.dados.id).first();
    expect(pg).toEqual({ taxa_centavos: p, valor_liquido_centavos: total - p! });
    await api("PUT", "/financeiro/taxas", { pix: 0, dinheiro: 0, debito: 150, credito: 900 });
    expect(await db.prepare("SELECT taxa_pagamento_centavos AS t FROM pedidos WHERE id = ?").bind(v.dados.id).first<number>("t")).toBe(p);
  });
});

describe("despesas", () => {
  it("lança paga, aparece no mês, no resumo e nos lançamentos", async () => {
    const r = await api("POST", "/despesas", despesa());
    expect(r.status).toBe(201);
    expect(r.dados.mensagem).toBe("Despesa de R$ 45,00 lançada.");
    const lista = await api("GET", "/despesas");
    expect(lista.dados.despesas).toHaveLength(1);
    expect(lista.dados.despesas[0]).toMatchObject({ data: hoje, pago: 1, pago_em: hoje, criado_por: "dona@exemplo.com" });
    expect(lista.dados.contas).toHaveLength(0);
    expect((await api("GET", "/resumo")).dados.atual.despesasCentavos).toBe(4500);
    expect((await api("GET", "/lancamentos")).dados[0]).toMatchObject({ tipo: "despesa", valor_centavos: 4500 });
  });

  it("conta a pagar: fica na lista até ser paga; pagar e desfazer", async () => {
    const r = await api("POST", "/despesas", despesa({ categoria: "aluguel_contas", descricao: "Internet (exemplo)", valor_centavos: 9990, pago: false, vencimento: "2099-01-10" }));
    expect(r.dados.mensagem).toContain("como conta a pagar");
    let lista = await api("GET", "/despesas");
    expect(lista.dados.contas).toHaveLength(1);
    expect(lista.dados.contas[0]).toMatchObject({ pago: 0, pago_em: null, vencimento: "2099-01-10" });
    expect((await api("GET", "/financeiro")).dados.contasAPagar).toMatchObject({ quantidade: 1, total_centavos: 9990, atrasadas: 0, proxima: "2099-01-10" });

    const pagar = await api("PATCH", `/despesas/${r.dados.id}`, { pago: true });
    expect(pagar.dados.mensagem).toBe("Conta de R$ 99,90 marcada como paga.");
    lista = await api("GET", "/despesas");
    expect(lista.dados.contas).toHaveLength(0);
    expect(lista.dados.despesas[0].pago_em).toBe(hoje);

    await api("POST", `/desfazer/${pagar.dados.auditoria_id}`);
    lista = await api("GET", "/despesas");
    expect(lista.dados.contas).toHaveLength(1);
    expect(lista.dados.contas[0].pago_em).toBeNull();
  });

  it("cancelar não apaga: some das contas e do resumo; desfazer traz de volta", async () => {
    const r = await api("POST", "/despesas", despesa());
    const c = await api("POST", `/despesas/${r.dados.id}/cancelar`);
    expect(c.status).toBe(200);
    expect(await db.prepare("SELECT COUNT(*) AS n FROM despesas").first<number>("n")).toBe(1);
    expect((await api("GET", "/resumo")).dados.atual.despesasCentavos).toBe(0);
    expect((await api("POST", `/despesas/${r.dados.id}/cancelar`)).status).toBe(409);
    expect((await api("PATCH", `/despesas/${r.dados.id}`, { valor_centavos: 100 })).status).toBe(409);
    await api("POST", `/desfazer/${c.dados.auditoria_id}`);
    expect((await api("GET", "/resumo")).dados.atual.despesasCentavos).toBe(4500);
  });

  it("editar guarda o antes e o depois; desfazer volta o valor", async () => {
    const r = await api("POST", "/despesas", despesa());
    const e = await api("PATCH", `/despesas/${r.dados.id}`, { valor_centavos: 5200, fornecedor: "Papelaria (exemplo)" });
    const aud = await db.prepare("SELECT antes, depois FROM auditoria WHERE id = ?").bind(e.dados.auditoria_id).first<{ antes: string; depois: string }>();
    expect(JSON.parse(aud!.antes)).toEqual({ valor_centavos: 4500, fornecedor: null });
    expect(JSON.parse(aud!.depois)).toEqual({ valor_centavos: 5200, fornecedor: "Papelaria (exemplo)" });
    await api("POST", `/desfazer/${e.dados.auditoria_id}`);
    expect((await api("GET", "/despesas")).dados.despesas[0]).toMatchObject({ valor_centavos: 4500, fornecedor: null });
  });

  it("recusa data no futuro, valor zero e estoque fora de compra de mercadoria", async () => {
    expect((await api("POST", "/despesas", despesa({ data: "2099-01-01" }))).status).toBe(400);
    expect((await api("POST", "/despesas", despesa({ valor_centavos: 0 }))).status).toBe(400);
    const v = await vid("conjunto-aliny");
    expect((await api("POST", "/despesas", despesa({ estoque: [{ variacao_id: v, qtd: 2 }] }))).status).toBe(400);
  });

  it("compra de mercadoria dá entrada no estoque (tamanho não contado passa a contar)", async () => {
    const v = await vid("conjunto-aliny");
    expect(await estoque(v)).toBeNull();
    const r = await api("POST", "/despesas", despesa({ categoria: "mercadoria", descricao: "Reposição (exemplo)", valor_centavos: 20000, estoque: [{ variacao_id: v, qtd: 5, custo_unit_centavos: 2000 }] }));
    expect(r.status).toBe(201);
    expect(r.dados.mensagem).toContain("5 peças entraram no estoque");
    expect(await estoque(v)).toBe(5);
    const mov = await db.prepare("SELECT tipo, qtd, custo_unit_centavos, despesa_id FROM movimentos_estoque WHERE variacao_id = ?").bind(v).first();
    expect(mov).toEqual({ tipo: "entrada", qtd: 5, custo_unit_centavos: 2000, despesa_id: r.dados.id });
    expect((await api("GET", "/despesas")).dados.despesas[0].pecas_estoque).toBe(5);

    // Desfazer na hora: cancela a despesa e tira as peças.
    await api("POST", `/desfazer/${r.dados.auditoria_id}`);
    expect(await estoque(v)).toBeNull();
    expect((await api("GET", "/despesas")).dados.despesas[0].cancelado_em).not.toBeNull();
  });

  it("não desfaz a compra se o estoque já mudou (uma venda no meio)", async () => {
    const v = await vid("conjunto-aliny");
    const r = await api("POST", "/despesas", despesa({ categoria: "mercadoria", descricao: "Reposição (exemplo)", valor_centavos: 20000, estoque: [{ variacao_id: v, qtd: 5 }] }));
    await api("POST", "/vendas", balcao([{ variacao_id: v, qtd: 1 }]));
    const d = await api("POST", `/desfazer/${r.dados.auditoria_id}`);
    expect(d.status).toBe(409);
    expect(await estoque(v)).toBe(4);
  });
});

describe("financeiro do mês", () => {
  it("lucro bruto desconta custo das peças, taxas e motoboy; avisa peça sem custo", async () => {
    await api("PUT", "/financeiro/taxas", { pix: 0, dinheiro: 0, debito: 150, credito: 450 });
    await db.prepare("UPDATE produtos SET custo_centavos = 2000 WHERE id = 'conjunto-aliny'").run();
    const bairro = await db.prepare("SELECT id FROM bairros WHERE frete_centavos IS NOT NULL ORDER BY id LIMIT 1").first<number>("id");
    const a = await api("POST", "/vendas", balcao([{ variacao_id: await vid("conjunto-aliny"), qtd: 2 }], { pagamento: "credito", entrega: { tipo: "entrega", bairro_id: bairro } }));
    await api("PATCH", `/pedidos/${a.dados.id}/entrega`, { motoboy: "Motoboy (exemplo)", custo_motoboy_centavos: 1000 });
    await api("POST", "/vendas", balcao([{ variacao_id: await vid("top-cynthia"), qtd: 1 }]));
    await api("POST", "/despesas", despesa({ categoria: "mercadoria", valor_centavos: 30000 }));
    await api("POST", "/despesas", despesa({ categoria: "anuncios", valor_centavos: 5000 }));

    const { dados: f } = await api("GET", "/financeiro");
    const totalA = a.dados.total_centavos as number;
    const taxaA = Math.round(totalA * 0.045);
    const vendas = totalA + 3899;
    expect(f.atual).toMatchObject({
      vendasCentavos: vendas, pedidos: 2, custoPecasCentavos: 4000, pecasSemCusto: 1, taxasCentavos: taxaA, motoboyCentavos: 1000,
      lucroBrutoCentavos: vendas - 4000 - taxaA - 1000, comprasMercadoriaCentavos: 30000, despesasLojaCentavos: 5000,
      lucroCentavos: vendas - 4000 - taxaA - 1000 - 5000, caixaCentavos: vendas - 35000,
    });
    expect(f.porPagamento).toEqual([
      { metodo: "credito", pedidos: 1, total_centavos: totalA, taxa_centavos: taxaA },
      { metodo: "pix", pedidos: 1, total_centavos: 3899, taxa_centavos: 0 },
    ]);
    expect(f.maisVendidos[0]).toMatchObject({ produto_id: "conjunto-aliny", nome: "Conjunto Aliny", pecas: 2 });
    expect(f.porDia).toHaveLength(Number(hoje.slice(8, 10)));
    expect(f.porDia.at(-1)).toEqual({ dia: hoje, vendasCentavos: vendas, despesasCentavos: 35000 });
    expect(f.mesAnterior).toBe(mesAnterior(mesAtualBelem()));

    const r = await api("GET", "/resumo");
    expect(r.dados.atual.lucroBrutoCentavos).toBe(f.atual.lucroBrutoCentavos);
    expect(r.dados.atual.pecasSemCusto).toBe(1);
  });

  it("pedido cancelado sai do lucro, dos mais vendidos e das formas de pagamento", async () => {
    const v = await api("POST", "/vendas", balcao([{ variacao_id: await vid("conjunto-aliny"), qtd: 1 }]));
    await api("POST", `/pedidos/${v.dados.id}/cancelar`, { motivo: "Teste de cancelamento" });
    const { dados: f } = await api("GET", "/financeiro");
    expect(f.atual.vendasCentavos).toBe(0);
    expect(f.maisVendidos).toHaveLength(0);
    expect(f.porPagamento).toHaveLength(0);
  });

  it("mês sem nada: tudo zero, sem quebrar", async () => {
    const { status, dados } = await api("GET", "/financeiro?mes=2026-01");
    expect(status).toBe(200);
    expect(dados.atual.lucroBrutoCentavos).toBe(0);
    expect(dados.atual.margemBruta).toBeNull();
    expect(dados.porDia).toHaveLength(31);
  });
});
