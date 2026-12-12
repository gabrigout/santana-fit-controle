// Promoções (F5c): a conta, a API e o que vai no catálogo e na venda.
import { beforeEach, describe, expect, it } from "vitest";
import app from "../src/worker/index";
import { criarBancoLocal } from "./ajuda/d1-local.mjs";
import { hojeBelem } from "../src/compartilhado/datas";
import { aplicarPromocoes, resumoDaPromocao, situacaoPromocao, type Promocao } from "../src/compartilhado/promocoes";
import { carregarCatalogo } from "../src/worker/catalogo";

let db: D1Database;
let env: Env;
const hoje = hojeBelem();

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

const promo = (extra: Partial<Promocao> = {}): Promocao => ({
  id: 1, nome: "Teste (exemplo)", tipo: "percentual", alvo_tipo: "tudo", alvo: null, valor: 1000, inicio: "2026-12-01", fim: "2026-12-31", ativa: 1, ...extra,
});
const itens = [
  { produto_id: "a", categoria: "Conjuntos", subtotal_centavos: 10000 },
  { produto_id: "b", categoria: "Tops", subtotal_centavos: 5000 },
];
const venda = (extra: R = {}) => ({ itens, bairro: null, hoje: "2026-12-12", ...extra });

describe("a conta das promoções", () => {
  it("porcentagem sobre a loja toda, por produto e por categoria", () => {
    expect(aplicarPromocoes([promo()], venda()).desconto_centavos).toBe(1500);
    expect(aplicarPromocoes([promo({ alvo_tipo: "produto", alvo: "b" })], venda()).desconto_centavos).toBe(500);
    expect(aplicarPromocoes([promo({ alvo_tipo: "categoria", alvo: "conjuntos" })], venda()).desconto_centavos).toBe(1000);
  });

  it("valor em reais nunca passa do que os itens custam", () => {
    expect(aplicarPromocoes([promo({ tipo: "valor", valor: 2000 })], venda()).desconto_centavos).toBe(2000);
    expect(aplicarPromocoes([promo({ tipo: "valor", valor: 99000 })], venda()).desconto_centavos).toBe(15000);
    expect(aplicarPromocoes([promo({ tipo: "valor", valor: 99000, alvo_tipo: "produto", alvo: "b" })], venda()).desconto_centavos).toBe(5000);
  });

  it("vale só a que mais desconta; frete grátis vale junto", () => {
    const r = aplicarPromocoes([promo({ id: 1, valor: 500 }), promo({ id: 2, valor: 2000 }), promo({ id: 3, tipo: "frete_gratis", valor: 0 })], venda());
    expect(r.desconto_centavos).toBe(3000);
    expect(r.desconto_de?.id).toBe(2);
    expect(r.frete_gratis).toBe(true);
  });

  it("fora do período ou pausada não vale (começo e fim inclusos)", () => {
    expect(aplicarPromocoes([promo({ inicio: "2026-12-13" })], venda()).desconto_centavos).toBe(0);
    expect(aplicarPromocoes([promo({ fim: "2026-12-11" })], venda()).desconto_centavos).toBe(0);
    expect(aplicarPromocoes([promo({ ativa: 0 })], venda()).desconto_centavos).toBe(0);
    expect(aplicarPromocoes([promo({ inicio: "2026-12-12", fim: "2026-12-12" })], venda()).desconto_centavos).toBe(1500);
    expect(situacaoPromocao(promo({ inicio: "2027-01-01", fim: "2027-01-02" }), "2026-12-12")).toBe("agendada");
  });

  it("por bairro e região só vale com entrega ali; frete grátis por produto precisa do item", () => {
    const bairro = { nome: "Marco", regiao: "Belém" };
    expect(aplicarPromocoes([promo({ alvo_tipo: "regiao", alvo: "Belém" })], venda({ bairro })).desconto_centavos).toBe(1500);
    expect(aplicarPromocoes([promo({ alvo_tipo: "regiao", alvo: "Belém" })], venda()).desconto_centavos).toBe(0);
    expect(aplicarPromocoes([promo({ alvo_tipo: "bairro", alvo: "marco", tipo: "frete_gratis", valor: 0 })], venda({ bairro })).frete_gratis).toBe(true);
    expect(aplicarPromocoes([promo({ alvo_tipo: "produto", alvo: "zzz", tipo: "frete_gratis", valor: 0 })], venda()).frete_gratis).toBe(false);
    expect(aplicarPromocoes([promo({ alvo_tipo: "produto", alvo: "a", tipo: "frete_gratis", valor: 0 })], venda()).frete_gratis).toBe(true);
  });

  it("resume em português", () => {
    expect(resumoDaPromocao({ tipo: "percentual", valor: 1050 })).toBe("10,5% de desconto");
    expect(resumoDaPromocao({ tipo: "valor", valor: 1500 })).toBe("R$ 15,00 de desconto");
    expect(resumoDaPromocao({ tipo: "frete_gratis", valor: 0 })).toBe("Frete grátis");
  });
});

const nova = (extra: R = {}) => ({ nome: "Semana do conjunto (exemplo)", tipo: "percentual", alvo_tipo: "tudo", alvo: null, valor: 1000, inicio: hoje, fim: hoje, ...extra });

describe("API de promoções", () => {
  it("criar, pausar, desfazer e listar com situação", async () => {
    const c = await api("POST", "/promocoes", nova());
    expect(c.status).toBe(201);
    let lista = (await api("GET", "/promocoes")).dados;
    expect(lista.promocoes[0].situacao).toBe("no_ar");
    expect(lista.opcoes.produtos.length).toBeGreaterThan(0);
    const p = await api("PATCH", `/promocoes/${lista.promocoes[0].id}`, { ativa: false });
    expect(p.dados.mensagem).toBe("Promoção pausada.");
    lista = (await api("GET", "/promocoes")).dados;
    expect(lista.promocoes[0].situacao).toBe("pausada");
    expect((await api("POST", `/desfazer/${p.dados.auditoria_id}`)).status).toBe(200);
    expect((await api("GET", "/promocoes")).dados.promocoes[0].situacao).toBe("no_ar");
    // com a pausa já desfeita, a criação volta a ser a mudança mais recente
    expect((await api("POST", `/desfazer/${c.dados.auditoria_id}`)).status).toBe(200);
  });

  it("desfazer a criação pausa a promoção, sem apagar", async () => {
    const c = await api("POST", "/promocoes", nova());
    expect((await api("POST", `/desfazer/${c.dados.auditoria_id}`)).status).toBe(200);
    expect(await db.prepare("SELECT ativa FROM promocoes").first("ativa")).toBe(0);
  });

  it("recusa datas trocadas, porcentagem absurda, valor baixo e alvo que não existe", async () => {
    expect((await api("POST", "/promocoes", nova({ inicio: "2026-12-20", fim: "2026-12-10" }))).status).toBe(400);
    expect((await api("POST", "/promocoes", nova({ valor: 9000 }))).status).toBe(400);
    expect((await api("POST", "/promocoes", nova({ valor: 50 }))).status).toBe(400);
    expect((await api("POST", "/promocoes", nova({ tipo: "valor", valor: 50 }))).status).toBe(400);
    expect((await api("POST", "/promocoes", nova({ alvo_tipo: "produto", alvo: "nao-existe" }))).status).toBe(400);
    expect((await api("POST", "/promocoes", nova({ alvo_tipo: "produto", alvo: null }))).status).toBe(400);
    expect((await api("POST", "/promocoes", nova({ nome: "ab" }))).status).toBe(400);
    expect((await api("POST", "/promocoes", nova({ inicio: "12/12/2026" }))).status).toBe(400);
  });

  it("frete grátis zera o valor e promoção de tudo ignora o alvo", async () => {
    await api("POST", "/promocoes", nova({ tipo: "frete_gratis", valor: 5000, alvo: "lixo" }));
    const row = await db.prepare("SELECT valor, alvo FROM promocoes").first<{ valor: number; alvo: string | null }>();
    expect(row).toEqual({ valor: 0, alvo: null });
  });

  it("alvo por produto, categoria, região e bairro que existem é aceito", async () => {
    const produto = (await db.prepare("SELECT id FROM produtos LIMIT 1").first<string>("id"))!;
    const categoria = (await db.prepare("SELECT nome FROM categorias LIMIT 1").first<string>("nome"))!;
    const b = (await db.prepare("SELECT nome, regiao FROM bairros LIMIT 1").first<{ nome: string; regiao: string }>())!;
    for (const [alvo_tipo, alvo] of [["produto", produto], ["categoria", categoria], ["regiao", b.regiao], ["bairro", b.nome]]) {
      expect((await api("POST", "/promocoes", nova({ alvo_tipo, alvo }))).status).toBe(201);
    }
  });
});

describe("onde as promoções aparecem", () => {
  it("catálogo do site: sem promoção no ar o campo some; com promoção no ar ele aparece", async () => {
    expect((await carregarCatalogo(db)).promocoes).toBeUndefined();
    await api("POST", "/promocoes", nova());
    await api("POST", "/promocoes", nova({ nome: "Já acabou (exemplo)", inicio: "2020-01-01", fim: "2020-01-02" }));
    await api("POST", "/promocoes", nova({ nome: "Pausada (exemplo)" }));
    const pausada = (await db.prepare("SELECT id FROM promocoes WHERE nome LIKE 'Pausada%'").first<number>("id"))!;
    await api("PATCH", `/promocoes/${pausada}`, { ativa: false });
    const c = await carregarCatalogo(db);
    expect(c.promocoes?.map((p) => p.nome)).toEqual(["Semana do conjunto (exemplo)"]);
  });

  it("dados da venda trazem só as que estão no ar hoje", async () => {
    await api("POST", "/promocoes", nova());
    await api("POST", "/promocoes", nova({ nome: "Futura (exemplo)", inicio: "2099-01-01", fim: "2099-01-02" }));
    const d = (await api("GET", "/venda/dados")).dados;
    expect(d.promocoes.map((p: R) => p.nome)).toEqual(["Semana do conjunto (exemplo)"]);
    expect(d.hoje).toBe(hoje);
  });
});
