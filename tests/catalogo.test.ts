import { describe, expect, it } from "vitest";
import { catalogoDoSite, criarBancoLocal } from "./ajuda/d1-local.mjs";
import { carregarCatalogo, type CatalogoDoSite } from "../src/worker/catalogo";

// Cópia de assets/js/produtos.js do santana-fit-site (branch gestao-pelo-painel).
const site = catalogoDoSite();

// O mesmo filtro que o Worker do site aplica (worker/index.js, normalizarCatalogo).
function normalizarCatalogo(d: CatalogoDoSite) {
  if (!d || typeof d !== "object" || !Array.isArray(d.produtos) || !Array.isArray(d.categorias)) return null;
  const produtos = d.produtos.filter(
    (p) =>
      p && typeof p.id === "string" && typeof p.nome === "string" && typeof p.categoria === "string" &&
      typeof p.preco === "number" && p.preco >= 0 && Array.isArray(p.fotos) && p.fotos.length > 0 && Array.isArray(p.tamanhos),
  );
  return produtos.length ? { ...d, produtos } : null;
}

describe("catálogo importado do site", () => {
  it("nasce idêntico ao produtos.js do site", async () => {
    const cat = await carregarCatalogo(criarBancoLocal());
    expect(cat.produtos).toEqual(site.produtos);
    expect(cat.categorias).toEqual(site.categorias);
    expect(cat.depoimentos).toEqual(site.depoimentos);
    expect(cat.loja).toEqual(site.loja);
    expect(cat.demonstracao).toBe(site.demonstracao);
    expect(cat.whatsapp).toBe(site.whatsapp);
    expect(cat.atacadoMinimo).toBe(site.atacadoMinimo);
    expect(cat.cartaoOnlineAcrescimo).toBe(site.cartaoOnlineAcrescimo);
    expect(cat.pausada).toBe(false);
  });

  it("os 26 produtos passam no filtro do site, nenhum é descartado", async () => {
    const cat = await carregarCatalogo(criarBancoLocal());
    expect(cat.produtos).toHaveLength(26);
    expect(normalizarCatalogo(cat)?.produtos).toHaveLength(26);
  });

  it("nunca leva custo nem dados internos", async () => {
    const db = criarBancoLocal();
    await db.prepare("UPDATE produtos SET custo_centavos = 1234").run();
    const texto = JSON.stringify(await carregarCatalogo(db));
    expect(texto).not.toMatch(/custo|1234|ordem|ativo|criado/);
  });
});

describe("regras do catálogo", () => {
  it("produto desativado some do site", async () => {
    const db = criarBancoLocal();
    await db.prepare("UPDATE produtos SET ativo = 0 WHERE id = 'conjunto-aliny'").run();
    const cat = await carregarCatalogo(db);
    expect(cat.produtos.map((p) => p.id)).not.toContain("conjunto-aliny");
    expect(cat.produtos).toHaveLength(25);
  });

  it("estoque só aparece quando todos os tamanhos foram contados", async () => {
    const db = criarBancoLocal();
    await db.prepare("UPDATE variacoes SET estoque = 4 WHERE produto_id = 'camiseta-dryfit' AND tamanho = 'M'").run();
    let p = (await carregarCatalogo(db)).produtos.find((x) => x.id === "camiseta-dryfit")!;
    expect(p.tamanhos).toEqual(["P", "M", "G"]);
    expect(p.estoque).toBeUndefined();
    expect(p.esgotado).toBeUndefined();

    await db.prepare("UPDATE variacoes SET estoque = 0 WHERE produto_id = 'camiseta-dryfit' AND tamanho <> 'M'").run();
    p = (await carregarCatalogo(db)).produtos.find((x) => x.id === "camiseta-dryfit")!;
    expect(p.estoque).toBe(4);
    expect(p.estoquePorTamanho).toEqual({ P: 0, M: 4, G: 0 });
    expect(p.esgotado).toBe(false);
  });

  it("esgotado quando tudo está em zero; saldo negativo conta como zero", async () => {
    const db = criarBancoLocal();
    await db.prepare("UPDATE variacoes SET estoque = -1 WHERE produto_id = 'body-splash-belkit'").run();
    const p = (await carregarCatalogo(db)).produtos.find((x) => x.id === "body-splash-belkit")!;
    expect(p.tamanhos).toEqual([]);
    expect(p.estoque).toBe(0);
    expect(p.esgotado).toBe(true);
    expect(p.estoquePorTamanho).toBeUndefined();
  });

  it("produto sem foto ou de categoria desativada fica de fora", async () => {
    const db = criarBancoLocal();
    await db.prepare("DELETE FROM fotos WHERE produto_id = 'camiseta'").run();
    await db.prepare("UPDATE categorias SET ativa = 0 WHERE nome = 'Perfumaria'").run();
    const cat = await carregarCatalogo(db);
    expect(cat.produtos.map((p) => p.id)).not.toContain("camiseta");
    expect(cat.produtos.some((p) => p.categoria === "Perfumaria")).toBe(false);
    expect(cat.categorias).not.toContain("Perfumaria");
  });

  it("depoimentos de exemplo só saem com a demonstração ligada", async () => {
    const db = criarBancoLocal();
    await db.prepare("UPDATE configuracoes SET valor = json_set(valor, '$.demonstracao', json('false')) WHERE chave = 'site'").run();
    await db.prepare("INSERT INTO depoimentos (nome, texto) VALUES ('Cliente real', 'Amei o conjunto.')").run();
    const cat = await carregarCatalogo(db);
    expect(cat.demonstracao).toBe(false);
    expect(cat.depoimentos).toEqual([{ nome: "Cliente real", texto: "Amei o conjunto." }]);
  });

  it("aviso vencido não aparece; loja pausada leva a mensagem", async () => {
    const db = criarBancoLocal();
    const site = (ate: string) =>
      JSON.stringify({ demonstracao: true, cartaoOnlineAcrescimo: 4.4, loja: {}, aviso: { texto: "Frete grátis", ate }, pausada: true, mensagemPausa: "Voltamos segunda!" });
    await db.prepare("UPDATE configuracoes SET valor = ? WHERE chave = 'site'").bind(site("2026-12-20T23:59:59-03:00")).run();
    const antes = await carregarCatalogo(db, new Date("2026-12-12T12:00:00Z"));
    expect(antes.aviso).toEqual({ texto: "Frete grátis", ate: "2026-12-20T23:59:59-03:00" });
    expect(antes.pausada).toBe(true);
    expect(antes.mensagemPausa).toBe("Voltamos segunda!");
    const depois = await carregarCatalogo(db, new Date("2026-12-21T12:00:00Z"));
    expect(depois.aviso).toBeUndefined();
  });
});
