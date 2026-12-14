// Mapa de vendas (M1): faixas, encaixe dos pontos e a API.
import { beforeEach, describe, expect, it } from "vitest";
import app from "../src/worker/index";
import { criarBancoLocal } from "./ajuda/d1-local.mjs";
import { encaixar, faixaDoFrete, raioDoPonto } from "../src/compartilhado/mapa";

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

describe("regras do mapa", () => {
  it("faixas de frete nos limites", () => {
    expect(faixaDoFrete(0)).toBe(1);
    expect(faixaDoFrete(500)).toBe(1);
    expect(faixaDoFrete(501)).toBe(2);
    expect(faixaDoFrete(1000)).toBe(2);
    expect(faixaDoFrete(1500)).toBe(3);
    expect(faixaDoFrete(1501)).toBe(4);
    expect(faixaDoFrete(null)).toBe("combinar");
  });

  it("encaixe: norte fica em cima, leste à direita, tudo dentro da área", () => {
    const pontos = [{ lat: -1.1, lon: -48.5 }, { lat: -1.5, lon: -48.2 }, { lat: -1.3, lon: -48.35 }];
    const e = encaixar(pontos, 600);
    const [norte, sul] = [e.posicao(pontos[0]!), e.posicao(pontos[1]!)];
    expect(norte.y).toBeLessThan(sul.y);
    expect(e.posicao({ lat: -1.3, lon: -48.2 }).x).toBeGreaterThan(e.posicao({ lat: -1.3, lon: -48.5 }).x);
    for (const p of pontos) {
      const { x, y } = e.posicao(p);
      expect(x).toBeGreaterThanOrEqual(0);
      expect(x).toBeLessThanOrEqual(e.largura);
      expect(y).toBeGreaterThanOrEqual(0);
      expect(y).toBeLessThanOrEqual(e.altura);
    }
  });

  it("um ponto só ou lista vazia não quebram", () => {
    expect(() => encaixar([], 400)).not.toThrow();
    const e = encaixar([{ lat: -1.4, lon: -48.4 }], 400);
    expect(Number.isFinite(e.posicao({ lat: -1.4, lon: -48.4 }).x)).toBe(true);
  });

  it("raio cresce com os pedidos, com teto", () => {
    expect(raioDoPonto(0)).toBeLessThan(raioDoPonto(1));
    expect(raioDoPonto(4)).toBeLessThan(raioDoPonto(25));
    expect(raioDoPonto(100000)).toBe(26);
  });
});

describe("API do mapa", () => {
  it("lista os bairros ativos com frete e a loja, sem vendas no começo", async () => {
    const { status, dados } = await api("GET", "/mapa");
    expect(status).toBe(200);
    expect(dados.loja.lat).toBeLessThan(0);
    expect(dados.bairros.length).toBe(89);
    expect(dados.totais).toEqual({ pedidos: 0, bairros_com_venda: 0 });
    expect(dados.bairros.every((b: R) => b.lat !== null && b.pedidos === 0)).toBe(true);
  });

  it("conta só entregas válidas no bairro; retirada, cancelado e outro mês ficam de fora", async () => {
    const bairro = (await db.prepare("SELECT id FROM bairros WHERE ativo = 1 LIMIT 1").first<number>("id"))!;
    const variacao = (await db.prepare("SELECT id FROM variacoes LIMIT 1").first<number>("id"))!;
    const entrega = (extra: R = {}) =>
      api("POST", "/vendas", { origem: "whatsapp", cliente: null, linhas: [{ variacao_id: variacao, qtd: 1 }], desconto_centavos: 0, pagamento: "pix", pago: true, entrega: { tipo: "entrega", bairro_id: bairro }, confirmar_estoque: true, ...extra });
    await entrega();
    await entrega();
    const cancelada = await entrega();
    await api("POST", `/pedidos/${cancelada.dados.id}/cancelar`, { motivo: "teste" });
    await entrega({ entrega: { tipo: "levou" } });
    await entrega({ data: "2026-01-10" });
    const { dados } = await api("GET", "/mapa");
    const b = dados.bairros.find((x: R) => x.id === bairro);
    expect(b.pedidos).toBe(2);
    expect(b.total).toBeGreaterThan(0);
    expect(dados.totais).toEqual({ pedidos: 2, bairros_com_venda: 1 });
  });

  it("pedido só com o nome do bairro (sem id) também entra no bairro certo", async () => {
    const b = (await db.prepare("SELECT id, nome, regiao FROM bairros WHERE ativo = 1 LIMIT 1").first<{ id: number; nome: string; regiao: string }>())!;
    await db
      .prepare("INSERT INTO pedidos (order_nsu, origem, data_venda, status_pagamento, entrega_tipo, bairro, regiao, total_centavos, criado_por) VALUES ('SF-TESTE-1', 'loja', ?, 'pago', 'entrega', ?, ?, 5000, 'teste')")
      .bind(new Date().toISOString().slice(0, 10), b.nome, b.regiao)
      .run();
    const { dados } = await api("GET", "/mapa");
    expect(dados.bairros.find((x: R) => x.id === b.id).pedidos).toBe(1);
  });

  it("bairro tirado das entregas some do mapa e a resposta não traz dado de cliente", async () => {
    const b = (await db.prepare("SELECT id FROM bairros LIMIT 1").first<number>("id"))!;
    await db.prepare("UPDATE bairros SET ativo = 0 WHERE id = ?").bind(b).run();
    const { dados } = await api("GET", "/mapa");
    expect(dados.bairros.length).toBe(88);
    expect(JSON.stringify(dados)).not.toMatch(/whatsapp|cliente/i);
  });

  it("recusa mês inválido", async () => {
    expect((await api("GET", "/mapa?mes=2026-99")).status).toBe(400);
  });
});
