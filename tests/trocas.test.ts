// Trocas, devoluções e crédito (F6b), com o Worker de verdade.
import { beforeEach, describe, expect, it } from "vitest";
import app from "../src/worker/index";
import { criarBancoLocal } from "./ajuda/d1-local.mjs";
import { frasePorValor, valorDaTroca, type ItemTroca } from "../src/compartilhado/trocas";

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
const primeiras = async (n: number) =>
  (await db.prepare("SELECT v.id, p.id AS produto FROM variacoes v JOIN produtos p ON p.id = v.produto_id ORDER BY v.id LIMIT ?").bind(n).all<{ id: number; produto: string }>()).results;
const estoque = async (id: number) => db.prepare("SELECT estoque FROM variacoes WHERE id = ?").bind(id).first<number | null>("estoque");
const venda = (linhas: unknown[], extra: R = {}) => ({ origem: "loja", cliente: null, linhas, desconto_centavos: 0, pagamento: "pix", pago: true, entrega: { tipo: "levou" }, ...extra });

/** Vende 2 peças da primeira variação (estoque 10 -> 8) e devolve os ids. */
async function pedidoPronto(pago = true) {
  const [a, b] = await primeiras(2);
  await db.prepare("UPDATE variacoes SET estoque = 10 WHERE id IN (?, ?)").bind(a!.id, b!.id).run();
  const r = await api("POST", "/vendas", venda([{ variacao_id: a!.id, qtd: 2 }], { pago }));
  return { pedido: r.dados.id as number, a: a!.id, b: b!.id };
}

describe("regra do valor", () => {
  const i = (qtd: number, unit: number): ItemTroca => ({ variacao_id: 1, nome: "x", variacao: "", qtd, unit_centavos: unit });
  it("devolução e crédito: o que voltou; troca: o que sai menos o que voltou", () => {
    expect(valorDaTroca("devolucao", [i(2, 5000)], [])).toBe(10000);
    expect(valorDaTroca("credito", [i(1, 5000)], [])).toBe(5000);
    expect(valorDaTroca("troca", [i(1, 5000)], [i(1, 7000)])).toBe(2000);
    expect(valorDaTroca("troca", [i(1, 5000)], [i(1, 3000)])).toBe(-2000);
  });
  it("frases em português", () => {
    const f = (c: number) => `R$ ${c / 100}`;
    expect(frasePorValor("devolucao", 5000, f)).toBe("Devolver R$ 50 à cliente");
    expect(frasePorValor("troca", 0, f)).toBe("Troca sem diferença");
    expect(frasePorValor("troca", -1000, f)).toBe("Sobram R$ 10 para a cliente");
  });
});

describe("API de trocas", () => {
  it("devolução: a peça volta ao estoque, vira movimento e fica na auditoria", async () => {
    const { pedido, a } = await pedidoPronto();
    expect(await estoque(a)).toBe(8);
    const r = await api("POST", `/pedidos/${pedido}/trocas`, { tipo: "devolucao", motivo: "Não serviu", volta: [{ variacao_id: a, qtd: 1 }] });
    expect(r.status).toBe(200);
    expect(r.dados.mensagem).toContain("1 peça voltou");
    expect(await estoque(a)).toBe(9);
    const mov = await db.prepare("SELECT tipo, qtd, pedido_id FROM movimentos_estoque WHERE tipo = 'devolucao'").first<{ tipo: string; qtd: number; pedido_id: number }>();
    expect(mov).toMatchObject({ qtd: 1, pedido_id: pedido });
    const audit = await db.prepare("SELECT acao, entidade FROM auditoria WHERE acao = 'troca.criou'").first<{ acao: string; entidade: string }>();
    expect(audit?.entidade).toBe("troca");
    const lista = await api("GET", `/pedidos/${pedido}/trocas`);
    expect(lista.dados.trocas).toHaveLength(1);
    expect(lista.dados.trocas[0].valor_centavos).toBeGreaterThan(0);
    expect(lista.dados.podem_voltar[0].qtd).toBe(1);
  });

  it("peça com defeito (repor: false) não volta ao estoque", async () => {
    const { pedido, a } = await pedidoPronto();
    const r = await api("POST", `/pedidos/${pedido}/trocas`, { tipo: "devolucao", motivo: "Veio rasgada", volta: [{ variacao_id: a, qtd: 1, repor: false }] });
    expect(r.status).toBe(200);
    expect(await estoque(a)).toBe(8);
    expect(r.dados.mensagem).not.toContain("voltou");
  });

  it("troca: a peça velha volta, a nova sai, e o valor é a diferença", async () => {
    const { pedido, a, b } = await pedidoPronto();
    const r = await api("POST", `/pedidos/${pedido}/trocas`, { tipo: "troca", motivo: "Tamanho", volta: [{ variacao_id: a, qtd: 1 }], sai: [{ variacao_id: b, qtd: 1 }] });
    expect(r.status).toBe(200);
    expect(await estoque(a)).toBe(9);
    expect(await estoque(b)).toBe(9);
    const t = (await api("GET", `/pedidos/${pedido}/trocas`)).dados.trocas[0];
    expect(t.sai[0].variacao_id).toBe(b);
    expect(typeof t.valor_centavos).toBe("number");
  });

  it("não deixa devolver mais do que foi vendido, nem duas vezes a mesma peça", async () => {
    const { pedido, a } = await pedidoPronto();
    const demais = await api("POST", `/pedidos/${pedido}/trocas`, { tipo: "devolucao", motivo: "Teste", volta: [{ variacao_id: a, qtd: 3 }] });
    expect(demais.status).toBe(409);
    expect((await api("POST", `/pedidos/${pedido}/trocas`, { tipo: "devolucao", motivo: "Teste", volta: [{ variacao_id: a, qtd: 2 }] })).status).toBe(200);
    const outra = await api("POST", `/pedidos/${pedido}/trocas`, { tipo: "devolucao", motivo: "Teste", volta: [{ variacao_id: a, qtd: 1 }] });
    expect(outra.status).toBe(409);
    expect(outra.dados.erro).toContain("já voltou por inteiro");
    expect(await estoque(a)).toBe(10);
  });

  it("peça que não é do pedido, troca sem peça nova e peça nova em devolução são recusadas", async () => {
    const { pedido, a, b } = await pedidoPronto();
    expect((await api("POST", `/pedidos/${pedido}/trocas`, { tipo: "devolucao", motivo: "Teste", volta: [{ variacao_id: b, qtd: 1 }] })).status).toBe(400);
    expect((await api("POST", `/pedidos/${pedido}/trocas`, { tipo: "troca", motivo: "Teste", volta: [{ variacao_id: a, qtd: 1 }] })).status).toBe(400);
    expect((await api("POST", `/pedidos/${pedido}/trocas`, { tipo: "devolucao", motivo: "Teste", volta: [{ variacao_id: a, qtd: 1 }], sai: [{ variacao_id: b, qtd: 1 }] })).status).toBe(400);
    expect((await api("POST", `/pedidos/${pedido}/trocas`, { tipo: "devolucao", motivo: "x", volta: [{ variacao_id: a, qtd: 1 }] })).status).toBe(400);
  });

  it("pedido não pago ou cancelado não tem troca", async () => {
    const aberto = await pedidoPronto(false);
    expect((await api("POST", `/pedidos/${aberto.pedido}/trocas`, { tipo: "devolucao", motivo: "Teste", volta: [{ variacao_id: aberto.a, qtd: 1 }] })).status).toBe(409);
    const pago = await pedidoPronto(true);
    await api("POST", `/pedidos/${pago.pedido}/cancelar`, { motivo: "Desistiu" });
    expect((await api("POST", `/pedidos/${pago.pedido}/trocas`, { tipo: "devolucao", motivo: "Teste", volta: [{ variacao_id: pago.a, qtd: 1 }] })).status).toBe(409);
    expect((await api("POST", "/pedidos/99999/trocas", { tipo: "credito", motivo: "Teste", volta: [{ variacao_id: 1, qtd: 1 }] })).status).toBe(404);
  });

  it("cancelar depois de uma devolução devolve só o que ainda estava fora", async () => {
    const { pedido, a } = await pedidoPronto();
    await api("POST", `/pedidos/${pedido}/trocas`, { tipo: "devolucao", motivo: "Teste", volta: [{ variacao_id: a, qtd: 1 }] });
    expect(await estoque(a)).toBe(9);
    await api("POST", `/pedidos/${pedido}/cancelar`, { motivo: "Desistiu" });
    expect(await estoque(a)).toBe(10);
  });

  it("resumo do mês soma por tipo", async () => {
    const { pedido, a } = await pedidoPronto();
    await api("POST", `/pedidos/${pedido}/trocas`, { tipo: "credito", motivo: "Vale na loja", volta: [{ variacao_id: a, qtd: 1 }] });
    const r = await api("GET", "/trocas");
    expect(r.dados.totais.quantidade).toBe(1);
    expect(r.dados.totais.credito_centavos).toBeGreaterThan(0);
    expect(r.dados.totais.devolvido_centavos).toBe(0);
    expect((await api("GET", "/trocas?mes=2026-13")).status).toBe(400);
  });
});
