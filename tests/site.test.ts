// API da tela "Site" (F5b), conferida pelo que chega ao catálogo do site.
import { beforeEach, describe, expect, it } from "vitest";
import app from "../src/worker/index";
import { carregarCatalogo } from "../src/worker/catalogo";
import { criarBancoLocal } from "./ajuda/d1-local.mjs";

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

async function api<T = Record<string, unknown>>(metodo: string, caminho: string, corpo?: unknown) {
  const r = await app.fetch(
    new Request(`http://localhost/api${caminho}`, { method: metodo, headers: corpo ? { "content-type": "application/json" } : {}, body: corpo ? JSON.stringify(corpo) : undefined }),
    env,
  );
  return { status: r.status, dados: (await r.json()) as T };
}
const site = (corpo: unknown) => api<{ auditoria_id: number; mensagem: string; erro?: string }>("PATCH", "/site", corpo);

describe("tela Site", () => {
  it("mostra o que o site tem hoje", async () => {
    const { dados } = await api<Record<string, unknown> & { depoimentos: unknown[] }>("GET", "/site");
    expect(dados).toMatchObject({ pausada: false, aviso: null, demonstracao: true, cartaoOnlineAcrescimo: 4.4, atacadoMinimo: 3, whatsapp: "5591920081828" });
    expect(dados.depoimentos).toHaveLength(3);
  });

  it("pausar a loja chega ao site e pode ser desfeito", async () => {
    const r = await site({ pausada: true, mensagemPausa: "Voltamos segunda-feira!" });
    expect(r.dados.mensagem).toMatch(/pausada/);
    let cat = await carregarCatalogo(db);
    expect(cat.pausada).toBe(true);
    expect(cat.mensagemPausa).toBe("Voltamos segunda-feira!");
    await api("POST", `/desfazer/${r.dados.auditoria_id}`);
    cat = await carregarCatalogo(db);
    expect(cat.pausada).toBe(false);
    expect(cat.mensagemPausa).toBeUndefined();
  });

  it("aviso do topo com data para acabar; tirar o aviso", async () => {
    await site({ aviso: { texto: "Frete grátis hoje em Belém!", ate: "2099-12-20T23:59:00-03:00" } });
    expect((await carregarCatalogo(db)).aviso).toEqual({ texto: "Frete grátis hoje em Belém!", ate: "2099-12-20T23:59:00-03:00" });
    await site({ aviso: null });
    expect((await carregarCatalogo(db)).aviso).toBeUndefined();
    expect((await site({ aviso: { texto: "Oi", ate: null } })).status).toBe(400);
    expect((await site({ aviso: { texto: "Aviso bom", ate: "20/12/2026" } })).status).toBe(400);
  });

  it("não desliga a demonstração com o endereço de exemplo", async () => {
    const r = await site({ demonstracao: false });
    expect(r.status).toBe(400);
    expect(r.dados.erro).toMatch(/endereço de exemplo/);
  });

  it("com endereço real, desliga a demonstração: some o exemplo, ficam os dados reais", async () => {
    await site({ loja: { endereco: "Tv. Estrela, 604, Pedreira · Belém-PA", email: "" } });
    const r = await site({ demonstracao: false });
    expect(r.status).toBe(200);
    const cat = await carregarCatalogo(db);
    expect(cat.demonstracao).toBe(false);
    expect(cat.depoimentos).toEqual([]);
    expect(cat.loja.endereco).toBe("Tv. Estrela, 604, Pedreira · Belém-PA");
    expect(cat.loja.email).toBeUndefined();
    expect(cat.loja.pagamento).toBeTruthy(); // campo que a tela não edita continua
    await api("POST", `/desfazer/${r.dados.auditoria_id}`);
    expect((await carregarCatalogo(db)).demonstracao).toBe(true);
  });

  it("regras de venda: atacado, cartão online e WhatsApp", async () => {
    expect((await site({ atacadoMinimo: 1 })).status).toBe(400);
    expect((await site({ cartaoOnlineAcrescimo: 20 })).status).toBe(400);
    expect((await site({ whatsapp: "91920081828" })).dados.erro).toMatch(/WhatsApp inválido/);
    await site({ atacadoMinimo: 4, cartaoOnlineAcrescimo: 4.2, whatsapp: "5591999990000" });
    const cat = await carregarCatalogo(db);
    expect([cat.atacadoMinimo, cat.cartaoOnlineAcrescimo, cat.whatsapp]).toEqual([4, 4.2, "5591999990000"]);
  });

  it("salvar sem mudança não registra nada", async () => {
    const r = await site({ pausada: false, atacadoMinimo: 3 });
    expect(r.dados.mensagem).toBe("Nada mudou.");
    expect(await db.prepare("SELECT COUNT(*) AS n FROM auditoria").first("n")).toBe(0);
  });
});

describe("depoimentos", () => {
  it("adiciona real, esconde exemplo, não edita exemplo", async () => {
    expect((await api("POST", "/depoimentos", { nome: "Cliente real", texto: "Amei o conjunto, veste muito bem." })).status).toBe(201);
    let cat = await carregarCatalogo(db);
    expect(cat.depoimentos).toHaveLength(4);
    const exemplo = (await db.prepare("SELECT id FROM depoimentos WHERE exemplo = 1 ORDER BY id LIMIT 1").first<number>("id"))!;
    expect((await api("PATCH", `/depoimentos/${exemplo}`, { texto: "Texto novo para o exemplo." })).status).toBe(400);
    const r = await api<{ auditoria_id: number }>("PATCH", `/depoimentos/${exemplo}`, { ativo: false });
    cat = await carregarCatalogo(db);
    expect(cat.depoimentos).toHaveLength(3);
    await api("POST", `/desfazer/${r.dados.auditoria_id}`);
    expect((await carregarCatalogo(db)).depoimentos).toHaveLength(4);
  });
});
