// Testes da API de produtos, categorias e estoque, rodando o Worker de verdade
// contra um banco em memória (todas as migrations aplicadas).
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
    DB: db,
    ASSETS: { fetch: async () => new Response("app") } as unknown as Fetcher,
    ACCESS_EQUIPE: "",
    ACCESS_AUD: "",
    AMBIENTE: "desenvolvimento",
    DEV_USUARIO_EMAIL: "dona@exemplo.com",
  };
});

async function api<T = Record<string, unknown>>(metodo: string, caminho: string, corpo?: unknown): Promise<{ status: number; dados: T }> {
  const r = await app.fetch(
    new Request(`http://localhost/api${caminho}`, {
      method: metodo,
      headers: corpo ? { "content-type": "application/json" } : {},
      body: corpo ? JSON.stringify(corpo) : undefined,
    }),
    env,
  );
  return { status: r.status, dados: (await r.json()) as T };
}

const idVariacao = async (produto: string, tamanho: string) =>
  (await db.prepare("SELECT id FROM variacoes WHERE produto_id = ? AND tamanho = ?").bind(produto, tamanho).first<number>("id"))!;

describe("produtos", () => {
  it("lista os 26 produtos importados, com foto e tamanhos", async () => {
    const { status, dados } = await api<{ id: string; foto: string; variacoes: unknown[] }[]>("GET", "/produtos");
    expect(status).toBe(200);
    expect(dados).toHaveLength(26);
    const dryfit = dados.find((p) => p.id === "camiseta-dryfit")!;
    expect(dryfit.foto).toBe("camiseta-dryfit-1.webp");
    expect(dryfit.variacoes).toHaveLength(3);
  });

  it("mudar o preço aparece no catálogo do site, registra a auditoria e pode ser desfeito", async () => {
    const r = await api<{ auditoria_id: number }>("PATCH", "/produtos/conjunto-aliny", { preco_centavos: 4799 });
    expect(r.status).toBe(200);
    let p = (await carregarCatalogo(db)).produtos.find((x) => x.id === "conjunto-aliny")!;
    expect(p.preco).toBe(47.99);

    const aud = await db.prepare("SELECT usuario_email, acao, antes, depois FROM auditoria WHERE id = ?").bind(r.dados.auditoria_id).first<Record<string, string>>();
    expect(aud).toEqual({ usuario_email: "dona@exemplo.com", acao: "produto.alterou", antes: '{"preco_centavos":4499}', depois: '{"preco_centavos":4799}' });

    expect((await api("POST", `/desfazer/${r.dados.auditoria_id}`)).status).toBe(200);
    p = (await carregarCatalogo(db)).produtos.find((x) => x.id === "conjunto-aliny")!;
    expect(p.preco).toBe(44.99);
    expect((await api("POST", `/desfazer/${r.dados.auditoria_id}`)).status).toBe(409);
  });

  it("desativar tira do site sem apagar; desfazer devolve", async () => {
    const r = await api<{ auditoria_id: number; mensagem: string }>("PATCH", "/produtos/top-cynthia", { ativo: false });
    expect(r.dados.mensagem).toMatch(/sai do site/);
    expect((await carregarCatalogo(db)).produtos.map((p) => p.id)).not.toContain("top-cynthia");
    expect(await db.prepare("SELECT COUNT(*) AS n FROM produtos WHERE id = 'top-cynthia'").first("n")).toBe(1);
    await api("POST", `/desfazer/${r.dados.auditoria_id}`);
    expect((await carregarCatalogo(db)).produtos.map((p) => p.id)).toContain("top-cynthia");
  });

  it("cria produto com id do site e uma variação por tamanho", async () => {
    const r = await api<{ id: string }>("POST", "/produtos", {
      nome: "Conjunto Márcia Exemplo", categoria: "Conjunto short", preco_centavos: 5999, atacado_centavos: 5499,
      custo_centavos: null, tecido: "Suplex", descricao: "Produto de teste.", nota: "", destaque: false, tamanhos: ["P", "M", "M", ""],
    });
    expect(r.status).toBe(201);
    expect(r.dados.id).toBe("conjunto-marcia-exemplo");
    const { results } = await db.prepare("SELECT tamanho, estoque FROM variacoes WHERE produto_id = ? ORDER BY ordem").bind(r.dados.id).all();
    expect(results).toEqual([{ tamanho: "P", estoque: null }, { tamanho: "M", estoque: null }]);
    // Sem foto ainda: não vai para o site (o site descartaria).
    expect((await carregarCatalogo(db)).produtos.map((p) => p.id)).not.toContain(r.dados.id);
  });

  it("recusa dados inválidos com mensagem que diz o que fazer", async () => {
    expect((await api("PATCH", "/produtos/conjunto-aliny", { preco_centavos: -1 })).dados).toEqual({ erro: "O valor não pode ser negativo." });
    expect((await api("PATCH", "/produtos/conjunto-aliny", { atacado_centavos: 9999 })).dados).toEqual({ erro: "O preço de atacado não pode ser maior que o de varejo." });
    expect((await api("PATCH", "/produtos/conjunto-aliny", { categoria: "Inventada" })).status).toBe(400);
    expect((await api("PATCH", "/produtos/nao-existe", { nome: "X Y" })).status).toBe(404);
  });
});

describe("estoque", () => {
  it("contagem, ajuste e desfazer, sempre com movimento registrado", async () => {
    const v = await idVariacao("camiseta-dryfit", "M");
    const contagem = await api<{ estoque: number; auditoria_id: number }>("POST", `/variacoes/${v}/movimentos`, { tipo: "contagem", novo: 5 });
    expect(contagem.dados.estoque).toBe(5);
    const ajuste = await api<{ estoque: number; auditoria_id: number }>("POST", `/variacoes/${v}/movimentos`, { tipo: "ajuste", qtd: -1, motivo: "Peça com defeito" });
    expect(ajuste.dados.estoque).toBe(4);
    const entrada = await api<{ estoque: number }>("POST", `/variacoes/${v}/movimentos`, { tipo: "entrada", qtd: 10, fornecedor: "Fornecedor exemplo" });
    expect(entrada.dados.estoque).toBe(14);

    const { results } = await db.prepare("SELECT tipo, qtd, motivo FROM movimentos_estoque WHERE variacao_id = ? ORDER BY id").bind(v).all();
    expect(results).toEqual([
      { tipo: "ajuste", qtd: 5, motivo: "Contagem: não contado → 5" },
      { tipo: "ajuste", qtd: -1, motivo: "Peça com defeito" },
      { tipo: "entrada", qtd: 10, motivo: null },
    ]);
    // O saldo é sempre a soma dos movimentos.
    expect(await db.prepare("SELECT SUM(qtd) AS s FROM movimentos_estoque WHERE variacao_id = ?").bind(v).first("s")).toBe(14);

    // Só dá para desfazer a mais recente.
    expect((await api("POST", `/desfazer/${ajuste.dados.auditoria_id}`)).status).toBe(409);
  });

  it("desfazer a primeira contagem volta para 'não contado'", async () => {
    const v = await idVariacao("camiseta-dryfit", "G");
    const r = await api<{ auditoria_id: number }>("POST", `/variacoes/${v}/movimentos`, { tipo: "contagem", novo: 3 });
    await api("POST", `/desfazer/${r.dados.auditoria_id}`);
    expect(await db.prepare("SELECT estoque FROM variacoes WHERE id = ?").bind(v).first("estoque")).toBeNull();
  });

  it("contar zero marca como contado, sem movimento", async () => {
    const v = await idVariacao("camiseta-dryfit", "P");
    const r = await api<{ estoque: number }>("POST", `/variacoes/${v}/movimentos`, { tipo: "contagem", novo: 0 });
    expect(r.dados.estoque).toBe(0);
    expect(await db.prepare("SELECT COUNT(*) AS n FROM movimentos_estoque WHERE variacao_id = ?").bind(v).first("n")).toBe(0);
  });

  it("ajuste sem motivo é recusado", async () => {
    const v = await idVariacao("camiseta-dryfit", "P");
    expect((await api("POST", `/variacoes/${v}/movimentos`, { tipo: "ajuste", qtd: 1, motivo: "" })).dados).toEqual({ erro: "Diga o motivo do ajuste." });
  });
});

describe("categorias", () => {
  it("renomear leva os produtos junto; desfazer volta tudo", async () => {
    const id = (await db.prepare("SELECT id FROM categorias WHERE nome = 'Top'").first<number>("id"))!;
    const r = await api<{ auditoria_id: number }>("PATCH", `/categorias/${id}`, { nome: "Tops" });
    expect(r.status).toBe(200);
    expect(await db.prepare("SELECT categoria FROM produtos WHERE id = 'top-cynthia'").first("categoria")).toBe("Tops");
    expect((await carregarCatalogo(db)).categorias).toContain("Tops");
    await api("POST", `/desfazer/${r.dados.auditoria_id}`);
    expect(await db.prepare("SELECT categoria FROM produtos WHERE id = 'top-cynthia'").first("categoria")).toBe("Top");
  });

  it("cria, recusa nome repetido e reordena", async () => {
    expect((await api("POST", "/categorias", { nome: "Acessórios" })).status).toBe(201);
    expect((await api("POST", "/categorias", { nome: "acessórios" })).status).toBe(409);
    const { dados } = await api<{ id: number }[]>("GET", "/categorias");
    const invertida = dados.map((c) => c.id).reverse();
    expect((await api("PUT", "/categorias/ordem", { ids: invertida })).status).toBe(200);
    expect((await carregarCatalogo(db)).categorias[0]).toBe("Acessórios");
  });
});
