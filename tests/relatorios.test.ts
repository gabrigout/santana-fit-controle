// Relatórios e CSV (F6a), com o Worker de verdade.
import { beforeEach, describe, expect, it } from "vitest";
import app from "../src/worker/index";
import { criarBancoLocal } from "./ajuda/d1-local.mjs";
import { hojeBelem, mesAtualBelem } from "../src/compartilhado/datas";
import { celulaCsv, montarCsv, reaisCsv } from "../src/compartilhado/csv";
import { diasEntre } from "../src/worker/rotas/relatorios";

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
async function chamar(metodo: string, caminho: string, corpo?: unknown) {
  return app.fetch(
    new Request(`http://localhost/api${caminho}`, { method: metodo, headers: corpo ? { "content-type": "application/json" } : {}, body: corpo ? JSON.stringify(corpo) : undefined }),
    env,
  );
}
const api = async (metodo: string, caminho: string, corpo?: unknown): Promise<{ status: number; dados: R }> => {
  const r = await chamar(metodo, caminho, corpo);
  return { status: r.status, dados: (await r.json()) as R };
};
const vid = async (produto: string) => (await db.prepare("SELECT id FROM variacoes WHERE produto_id = ? ORDER BY id LIMIT 1").bind(produto).first<number>("id"))!;
const venda = async (produto: string, qtd: number, extra: R = {}) =>
  api("POST", "/vendas", {
    origem: "loja", cliente: null, linhas: [{ variacao_id: await vid(produto), qtd }], desconto_centavos: 0, pagamento: "pix", pago: true, entrega: { tipo: "levou" }, confirmar_estoque: true, ...extra,
  });

describe("CSV", () => {
  it("separador, vírgula decimal, aspas e BOM", () => {
    expect(reaisCsv(1234)).toBe("12,34");
    expect(celulaCsv('Top "Aliny"; P')).toBe('"Top ""Aliny""; P"');
    expect(montarCsv(["A", "B"], [["x", 5]])).toBe("﻿A;B\r\nx;5\r\n");
  });
  it("não deixa o Excel ler texto como fórmula", () => {
    expect(celulaCsv("=SOMA(A1)")).toBe("'=SOMA(A1)");
    expect(celulaCsv("+55 91")).toBe("'+55 91");
    expect(celulaCsv(-5)).toBe("-5");
  });
});

describe("relatórios", () => {
  it("dias entre datas", () => {
    expect(diasEntre("2026-12-01", "2026-12-12")).toBe(11);
    expect(diasEntre("2026-12-12", "2026-12-12")).toBe(0);
  });

  it("mês sem venda devolve tudo vazio", async () => {
    const { dados } = await api("GET", "/relatorios");
    expect(dados.resumo).toEqual({ pedidos: 0, vendas: 0, pecas: 0, ticket_medio: null });
    expect(dados.mais_vendidos).toEqual([]);
  });

  it("mais vendidos, formas de pagamento, origem e bairro; cancelado não conta", async () => {
    const ids = (await db.prepare("SELECT id FROM produtos WHERE ativo = 1 ORDER BY id LIMIT 2").all<{ id: string }>()).results.map((r) => r.id);
    await venda(ids[0]!, 3);
    await venda(ids[1]!, 1, { pagamento: "dinheiro", origem: "whatsapp" });
    const cancelada = await venda(ids[1]!, 5);
    await api("POST", `/pedidos/${cancelada.dados.id}/cancelar`, { motivo: "teste" });
    const { dados } = await api("GET", "/relatorios");
    expect(dados.resumo.pedidos).toBe(2);
    expect(dados.resumo.pecas).toBe(4);
    expect(dados.mais_vendidos[0].pecas).toBe(3);
    expect(dados.mais_vendidos).toHaveLength(2);
    expect(dados.por_pagamento.map((p: R) => p.nome).sort()).toEqual(["Dinheiro", "Pix"]);
    expect(dados.por_origem.map((o: R) => o.nome).sort()).toEqual(["Loja", "WhatsApp"]);
    expect(dados.por_bairro[0].bairro).toBe("Sem entrega");
    expect(dados.resumo.ticket_medio).toBe(Math.round(dados.resumo.vendas / 2));
  });

  it("produtos parados: sem venda há tempo, com peça ou ainda sem contagem", async () => {
    const prod = (await db.prepare("SELECT id FROM produtos WHERE ativo = 1 ORDER BY id LIMIT 3").all<{ id: string }>()).results.map((r) => r.id);
    await db.prepare("UPDATE produtos SET criado_em = '2026-01-01T00:00:00.000Z'").run();
    await db.prepare("UPDATE variacoes SET estoque = 4 WHERE produto_id = ?").bind(prod[0]).run();
    await db.prepare("UPDATE variacoes SET estoque = 0 WHERE produto_id = ?").bind(prod[1]).run();
    await venda(prod[0]!, 1); // vendeu hoje: não é parado
    await db.prepare("UPDATE variacoes SET estoque = 3 WHERE produto_id = ?").bind(prod[2]).run();
    const { dados } = await api("GET", "/relatorios?dias=60");
    const ids = dados.parados.map((p: R) => p.id);
    expect(ids).not.toContain(prod[0]); // vendeu hoje
    expect(ids).not.toContain(prod[1]); // estoque zerado e contado
    expect(ids).toContain(prod[2]);
    expect(dados.parados.find((p: R) => p.id === prod[2]).ultima_venda).toBeNull();
    // cadastro novo ainda não é "parado"
    await db.prepare("UPDATE produtos SET criado_em = ? WHERE id = ?").bind(`${hojeBelem()}T10:00:00.000Z`, prod[2]).run();
    expect((await api("GET", "/relatorios?dias=60")).dados.parados.map((p: R) => p.id)).not.toContain(prod[2]);
  });

  it("recusa mês inválido", async () => {
    expect((await api("GET", "/relatorios?mes=2026-13")).status).toBe(400);
    expect((await chamar("GET", "/relatorios/vendas.csv?mes=abc")).status).toBe(400);
  });
});

describe("exportação CSV", () => {
  it("vendas do mês: arquivo para baixar, sem nome nem WhatsApp da cliente", async () => {
    const p = (await db.prepare("SELECT id FROM produtos WHERE ativo = 1 LIMIT 1").first<string>("id"))!;
    await venda(p, 2, { cliente: { nome: "Cliente Sigilosa", whatsapp: "5591900000001" } });
    const r = await chamar("GET", `/relatorios/vendas.csv?mes=${mesAtualBelem()}`);
    expect(r.status).toBe(200);
    expect(r.headers.get("content-type")).toContain("text/csv");
    expect(r.headers.get("content-disposition")).toContain(`vendas-${mesAtualBelem()}.csv`);
    const bytes = new Uint8Array(await r.arrayBuffer());
    expect([...bytes.slice(0, 3)]).toEqual([0xef, 0xbb, 0xbf]); // BOM: o Excel acerta os acentos
    const texto = new TextDecoder().decode(bytes);
    expect(texto.startsWith("Pedido;Data;")).toBe(true);
    expect(texto.split("\r\n").filter(Boolean)).toHaveLength(2);
    expect(texto).not.toMatch(/Sigilosa|5591900000001/);
  });

  it("despesas do mês", async () => {
    await api("POST", "/despesas", { categoria: "embalagem", descricao: "=Sacolas (exemplo)", valor_centavos: 4500, pago: true });
    const texto = await (await chamar("GET", "/relatorios/despesas.csv")).text();
    expect(texto).toContain("Embalagem");
    expect(texto).toContain("'=Sacolas (exemplo)");
    expect(texto).toContain("45,00");
  });
});
