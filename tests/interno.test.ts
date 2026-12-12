// /interno/*: o que o site chama. Token obrigatório, nenhum dado sem ele.
import { beforeEach, describe, expect, it } from "vitest";
import app from "../src/worker/index";
import { tokensIguais } from "../src/worker/rotas/interno";
import { criarBancoLocal } from "./ajuda/d1-local.mjs";
import type { CatalogoDoSite } from "../src/worker/catalogo";
import type { FreteDoSite } from "../src/worker/frete";

const TOKEN = "token-de-teste-bem-comprido-0123456789";
let env: Env;

beforeEach(() => {
  // Ambiente "de produção": sem login simulado e sem Access configurado.
  env = {
    DB: criarBancoLocal(),
    ASSETS: { fetch: async () => new Response("app") } as unknown as Fetcher,
    ACCESS_EQUIPE: "lojaexemplo.cloudflareaccess.com",
    ACCESS_AUD: "aud",
    AMBIENTE: "",
    DEV_USUARIO_EMAIL: "",
    INTEGRACAO_TOKEN: TOKEN,
  };
});

const chamar = (caminho: string, token?: string) =>
  app.fetch(new Request(`https://painel${caminho}`, { headers: token === undefined ? {} : { Authorization: `Bearer ${token}` } }), env);

// Os mesmos filtros do Worker do site (worker/index.js, branch gestao-pelo-painel).
function normalizarCatalogo(d: CatalogoDoSite) {
  if (!d || typeof d !== "object" || !Array.isArray(d.produtos) || !Array.isArray(d.categorias)) return null;
  const produtos = d.produtos.filter(
    (p) => p && typeof p.id === "string" && typeof p.nome === "string" && typeof p.categoria === "string" &&
      typeof p.preco === "number" && p.preco >= 0 && Array.isArray(p.fotos) && p.fotos.length > 0 && Array.isArray(p.tamanhos),
  );
  return produtos.length ? { ...d, produtos } : null;
}
const freteValido = (d: FreteDoSite) =>
  d && typeof d === "object" && Array.isArray(d.regioes) && d.regioes.length > 0 && d.regioes.every((r) => r && typeof r.nome === "string" && Array.isArray(r.bairros));

describe("/interno", () => {
  it("catálogo com o token certo: o site aceita os 26 produtos", async () => {
    const r = await chamar("/interno/catalogo", TOKEN);
    expect(r.status).toBe(200);
    expect(r.headers.get("cache-control")).toBe("no-store");
    const cat = (await r.json()) as CatalogoDoSite;
    expect(normalizarCatalogo(cat)?.produtos).toHaveLength(26);
  });

  it("frete com o token certo: formato que o site aceita, 89 bairros", async () => {
    const r = await chamar("/interno/frete", TOKEN);
    expect(r.status).toBe(200);
    const frete = (await r.json()) as FreteDoSite;
    expect(freteValido(frete)).toBe(true);
    expect(frete.regioes.reduce((s, x) => s + x.bairros.length, 0)).toBe(89);
  });

  it("sem token ou com token errado: 401 e nenhum dado", async () => {
    for (const token of [undefined, "", "errado", TOKEN + "x", TOKEN.slice(0, -1)]) {
      const r = await chamar("/interno/catalogo", token);
      expect(r.status).toBe(401);
      expect(await r.json()).toEqual({ erro: "Não autorizado." });
    }
    expect((await chamar("/interno/frete", "errado")).status).toBe(401);
  });

  it("sem o segredo configurado no painel, recusa tudo", async () => {
    env.INTEGRACAO_TOKEN = undefined;
    expect((await chamar("/interno/catalogo", TOKEN)).status).toBe(503);
  });

  it("não precisa do login do Access, mas o resto do painel continua exigindo", async () => {
    expect((await chamar("/interno/catalogo", TOKEN)).status).toBe(200);
    expect((await chamar("/api/produtos")).status).toBe(401);
    expect((await chamar("/api/produtos", TOKEN)).status).toBe(401);
  });

  it("rota interna desconhecida: 404 (depois do token)", async () => {
    expect((await chamar("/interno/pedidos", TOKEN)).status).toBe(404);
    expect((await chamar("/interno/pedidos")).status).toBe(401);
  });

  it("compara tokens corretamente", async () => {
    expect(await tokensIguais("abc", "abc")).toBe(true);
    expect(await tokensIguais("abc", "abd")).toBe(false);
    expect(await tokensIguais("abc", "abcd")).toBe(false);
  });
});
