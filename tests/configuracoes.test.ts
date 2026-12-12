// Frete editável e equipe (F5c), com o Worker de verdade.
import { beforeEach, describe, expect, it } from "vitest";
import app from "../src/worker/index";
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

type R = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
async function api(metodo: string, caminho: string, corpo?: unknown): Promise<{ status: number; dados: R }> {
  const r = await app.fetch(
    new Request(`http://localhost/api${caminho}`, { method: metodo, headers: corpo ? { "content-type": "application/json" } : {}, body: corpo ? JSON.stringify(corpo) : undefined }),
    env,
  );
  return { status: r.status, dados: (await r.json()) as R };
}
const precos = async () => (await db.prepare("SELECT id, frete_centavos FROM bairros ORDER BY id").all()).results;

describe("frete", () => {
  it("lista a regra e todos os bairros", async () => {
    const { dados } = await api("GET", "/frete");
    expect(dados.regra.gratis_ate_m).toBe(500);
    expect(dados.texto).toContain("grátis");
    expect(dados.bairros.length).toBeGreaterThan(50);
  });

  it("editar o preço de um bairro, ficar a combinar, desativar e desfazer", async () => {
    const b = (await db.prepare("SELECT id, frete_centavos FROM bairros WHERE ativo = 1 AND frete_centavos > 0 LIMIT 1").first<{ id: number; frete_centavos: number }>())!;
    const r = await api("PATCH", `/bairros/${b.id}`, { frete_centavos: 1234 });
    expect(r.status).toBe(200);
    expect(await db.prepare("SELECT frete_centavos FROM bairros WHERE id = ?").bind(b.id).first("frete_centavos")).toBe(1234);
    expect((await api("PATCH", `/bairros/${b.id}`, { frete_centavos: null })).status).toBe(200);
    const off = await api("PATCH", `/bairros/${b.id}`, { ativo: false });
    expect(off.dados.mensagem).toContain("tirado das entregas");
    expect((await api("POST", `/desfazer/${off.dados.auditoria_id}`)).status).toBe(200);
    expect(await db.prepare("SELECT ativo FROM bairros WHERE id = ?").bind(b.id).first("ativo")).toBe(1);
    expect(await db.prepare("SELECT COUNT(*) AS n FROM auditoria WHERE acao = 'bairro.alterou'").first("n")).toBe(3);
  });

  it("recusa frete negativo e bairro que não existe; sem mudança não grava", async () => {
    expect((await api("PATCH", "/bairros/1", { frete_centavos: -5 })).status).toBe(400);
    expect((await api("PATCH", "/bairros/999999", { ativo: false })).status).toBe(404);
    const b = (await db.prepare("SELECT id, frete_centavos FROM bairros LIMIT 1").first<{ id: number; frete_centavos: number }>())!;
    const igual = await api("PATCH", `/bairros/${b.id}`, { frete_centavos: b.frete_centavos });
    expect(igual.dados.auditoria_id).toBe(0);
  });

  it("nova regra recalcula os bairros e desfaz tudo", async () => {
    const antes = await precos();
    const { dados: atual } = await api("GET", "/frete");
    const regra = { ...atual.regra, ate_1km_centavos: 500 };
    const r = await api("PUT", "/frete/regra", { regra, recalcular: true });
    expect(r.status).toBe(200);
    expect(await precos()).not.toEqual(antes);
    const d = await api("POST", `/desfazer/${r.dados.auditoria_id}`);
    expect(d.status).toBe(200);
    expect(await precos()).toEqual(antes);
    expect((await api("GET", "/frete")).dados.regra).toEqual(atual.regra);
  });

  it("salvar a regra sem recalcular mantém os preços; o site recebe o texto novo", async () => {
    const antes = await precos();
    const { dados: atual } = await api("GET", "/frete");
    const r = await api("PUT", "/frete/regra", { regra: { ...atual.regra, gratis_ate_m: 300 }, recalcular: false });
    expect(r.dados.mensagem).toContain("ficaram como estavam");
    expect(await precos()).toEqual(antes);
    expect((await api("GET", "/frete")).dados.texto).toContain("Até 300 m grátis");
  });

  it("não desfaz a regra se um bairro foi mexido depois", async () => {
    const { dados: atual } = await api("GET", "/frete");
    const r = await api("PUT", "/frete/regra", { regra: { ...atual.regra, ate_1km_centavos: 500 }, recalcular: true });
    const b = (await db.prepare("SELECT id FROM bairros WHERE frete_centavos > 0 LIMIT 1").first<{ id: number }>())!;
    await api("PATCH", `/bairros/${b.id}`, { frete_centavos: 99 });
    const d = await api("POST", `/desfazer/${r.dados.auditoria_id}`);
    expect(d.status).toBe(409);
  });

  it("recusa regra inválida", async () => {
    const { dados: atual } = await api("GET", "/frete");
    const ruim = (faixas: unknown) => api("PUT", "/frete/regra", { regra: { ...atual.regra, faixas }, recalcular: true });
    expect((await ruim([])).status).toBe(400);
    expect((await ruim([{ ate_km: null, por_km_centavos: 100 }, { ate_km: 10, por_km_centavos: 90 }])).status).toBe(400);
    expect((await ruim([{ ate_km: 10, por_km_centavos: 100 }])).status).toBe(400);
    expect((await ruim([{ ate_km: 10, por_km_centavos: 100 }, { ate_km: 5, por_km_centavos: 90 }, { ate_km: null, por_km_centavos: 80 }])).status).toBe(400);
    expect((await ruim([{ ate_km: 10, por_km_centavos: -1 }, { ate_km: null, por_km_centavos: 80 }])).status).toBe(400);
  });
});

describe("equipe", () => {
  it("adiciona, edita, desativa e desfaz", async () => {
    const novo = await api("POST", "/equipe", { email: "  Nova@Exemplo.com ", nome: "Nova Pessoa", perfil: "dona" });
    expect(novo.status).toBe(201);
    expect(await db.prepare("SELECT perfil FROM usuarios WHERE email = 'nova@exemplo.com'").first("perfil")).toBe("dona");
    expect((await api("POST", "/equipe", { email: "nova@exemplo.com", nome: "Outra", perfil: "admin" })).status).toBe(409);
    const off = await api("PATCH", "/equipe/nova@exemplo.com", { ativo: false });
    expect(off.dados.mensagem).toContain("perdeu o acesso");
    expect(await db.prepare("SELECT ativo FROM usuarios WHERE email = 'nova@exemplo.com'").first("ativo")).toBe(0);
    expect((await api("POST", `/desfazer/${off.dados.auditoria_id}`)).status).toBe(200);
    expect(await db.prepare("SELECT ativo FROM usuarios WHERE email = 'nova@exemplo.com'").first("ativo")).toBe(1);
    expect((await api("GET", "/equipe")).dados.membros).toHaveLength(2);
  });

  it("desfazer a entrada deixa a pessoa inativa, sem apagar", async () => {
    const novo = await api("POST", "/equipe", { email: "a@exemplo.com", nome: "Ana Exemplo", perfil: "admin" });
    expect((await api("POST", `/desfazer/${novo.dados.auditoria_id}`)).status).toBe(200);
    expect(await db.prepare("SELECT ativo FROM usuarios WHERE email = 'a@exemplo.com'").first("ativo")).toBe(0);
  });

  it("não deixa a pessoa tirar o próprio acesso e valida e-mail", async () => {
    expect((await api("PATCH", "/equipe/dona@exemplo.com", { ativo: false })).status).toBe(400);
    expect((await api("POST", "/equipe", { email: "sem-arroba", nome: "Fulana", perfil: "admin" })).status).toBe(400);
    expect((await api("PATCH", "/equipe/ninguem@exemplo.com", { ativo: false })).status).toBe(404);
    expect((await api("POST", "/equipe", { email: "b@exemplo.com", nome: "Bia", perfil: "chefe" })).status).toBe(400);
  });
});
