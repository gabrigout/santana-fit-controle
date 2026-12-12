// API das Configurações (fase F5c): frete por bairro, regra do frete e equipe.
// Tudo auditado e com desfazer.
import { Hono } from "hono";
import { zValidator } from "@hono/zod-validator";
import { z, type ZodType } from "zod";
import { auditar, criarComAuditoria, gravarComAuditoria } from "../auditoria";
import { recalcularBairros, textoDaRegra, type RegraFrete } from "../frete";
import type { Contexto } from "../tipos";
import type { ErroApi } from "../../compartilhado/tipos";

const configuracoes = new Hono<Contexto>();

function corpo<T extends ZodType>(esquema: T) {
  return zValidator("json", esquema, (r, c) => {
    if (!r.success) return c.json<ErroApi>({ erro: r.error.issues[0]?.message ?? "Dados inválidos." }, 400);
  });
}

// ---------- Frete ----------

export interface BairroFrete {
  id: number;
  nome: string;
  regiao: string;
  cidade: string;
  km: number | null;
  frete_centavos: number | null;
  ativo: number;
}

const esquemaRegra = z
  .object({
    gratis_ate_m: z.number().int("Use metros inteiros.").min(0).max(2000, "Frete grátis só até 2000 m."),
    ate_1km_centavos: z.number().int().min(0, "O valor não pode ser negativo.").max(5000, "Valor alto demais para o 1º km."),
    faixas: z
      .array(
        z.object({
          ate_km: z.number().int("Use km inteiros.").min(2, "A faixa começa depois do 1º km.").max(200).nullable(),
          por_km_centavos: z.number().int().min(0, "O valor não pode ser negativo.").max(2000, "Valor por km alto demais."),
        }),
      )
      .min(1, "Coloque pelo menos uma faixa.")
      .max(4, "No máximo 4 faixas."),
    a_combinar: z.array(z.string().trim().min(1).max(40)).max(10),
  })
  .superRefine((r, ctx) => {
    const ultima = r.faixas.length - 1;
    r.faixas.forEach((f, i) => {
      if (i < ultima && f.ate_km === null) ctx.addIssue({ code: "custom", message: "Só a última faixa pode ficar sem limite de km." });
      if (i === ultima && f.ate_km !== null) ctx.addIssue({ code: "custom", message: "A última faixa precisa ser a de “acima de”, sem limite de km." });
      if (i > 0 && f.ate_km !== null && r.faixas[i - 1]!.ate_km !== null && f.ate_km <= r.faixas[i - 1]!.ate_km!) {
        ctx.addIssue({ code: "custom", message: "Os limites de km das faixas precisam ir crescendo." });
      }
    });
  });

const BAIRROS = "SELECT id, nome, regiao, cidade, km, frete_centavos, ativo FROM bairros ORDER BY regiao, nome";

async function lerRegra(db: D1Database): Promise<RegraFrete> {
  const v = await db.prepare("SELECT valor FROM configuracoes WHERE chave = 'regra_frete'").first<string>("valor");
  return JSON.parse(v ?? "{}") as RegraFrete;
}

const gravarRegra = (db: D1Database, regra: RegraFrete, usuario: string) =>
  db
    .prepare(
      `INSERT INTO configuracoes (chave, valor, atualizado_por) VALUES ('regra_frete', ?, ?)
       ON CONFLICT (chave) DO UPDATE SET valor = excluded.valor, atualizado_por = excluded.atualizado_por, atualizado_em = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')`,
    )
    .bind(JSON.stringify(regra), usuario);

configuracoes.get("/frete", async (c) => {
  const db = c.env.DB;
  const regra = await lerRegra(db);
  const { results } = await db.prepare(BAIRROS).all<BairroFrete>();
  return c.json({ regra, texto: textoDaRegra(regra), bairros: results });
});

configuracoes.put("/frete/regra", corpo(z.object({ regra: esquemaRegra, recalcular: z.boolean() })), async (c) => {
  const db = c.env.DB;
  const usuario = c.get("usuario").email;
  const { regra, recalcular } = c.req.valid("json");
  const antesRegra = await lerRegra(db);
  const { results } = await db.prepare(BAIRROS).all<BairroFrete>();
  const antes = { regra: antesRegra, precos: results.map((b) => ({ id: b.id, frete_centavos: b.frete_centavos })) };
  const novos = recalcular
    ? recalcularBairros(
        results.filter((b) => b.km !== null).map((b) => ({ id: b.id, regiao: b.regiao, km: b.km! })),
        regra,
      )
    : [];
  const mudou = new Map(novos.map((n) => [n.id, n.frete_centavos]));
  const depois = { regra, precos: antes.precos.map((p) => ({ id: p.id, frete_centavos: mudou.has(p.id) ? mudou.get(p.id)! : p.frete_centavos })) };
  if (JSON.stringify(antes) === JSON.stringify(depois)) return c.json({ ok: true, auditoria_id: 0, mensagem: "Nada mudou." });

  const alterados = depois.precos.filter((p, i) => p.frete_centavos !== antes.precos[i]!.frete_centavos);
  const mudancas = [gravarRegra(db, regra, usuario), ...alterados.map((p) => db.prepare("UPDATE bairros SET frete_centavos = ? WHERE id = ?").bind(p.frete_centavos, p.id))];
  const auditoriaId = await gravarComAuditoria(db, mudancas, auditar(db, usuario, "frete.regra", "frete", "regra", antes, depois));
  return c.json({
    ok: true,
    auditoria_id: auditoriaId,
    mensagem: recalcular ? `Regra salva. ${alterados.length} ${alterados.length === 1 ? "bairro mudou" : "bairros mudaram"} de preço.` : "Regra salva. Os preços dos bairros ficaram como estavam.",
  });
});

const esquemaBairro = z
  .object({
    frete_centavos: z.number().int("Use centavos inteiros.").min(0, "O frete não pode ser negativo.").max(50000, "Frete alto demais.").nullable(),
    ativo: z.boolean(),
  })
  .partial();

configuracoes.patch("/bairros/:id", corpo(esquemaBairro), async (c) => {
  const id = Number(c.req.param("id"));
  const d = c.req.valid("json");
  const db = c.env.DB;
  const atual = await db.prepare("SELECT frete_centavos, ativo FROM bairros WHERE id = ?").bind(id).first<{ frete_centavos: number | null; ativo: number }>();
  if (!atual) return c.json<ErroApi>({ erro: "Bairro não encontrado." }, 404);
  const depois = {
    frete_centavos: d.frete_centavos === undefined ? atual.frete_centavos : d.frete_centavos,
    ativo: d.ativo === undefined ? atual.ativo : d.ativo ? 1 : 0,
  };
  if (depois.frete_centavos === atual.frete_centavos && depois.ativo === atual.ativo) return c.json({ ok: true, auditoria_id: 0, mensagem: "Nada mudou." });
  const auditoriaId = await gravarComAuditoria(
    db,
    [db.prepare("UPDATE bairros SET frete_centavos = ?, ativo = ? WHERE id = ?").bind(depois.frete_centavos, depois.ativo, id)],
    auditar(db, c.get("usuario").email, "bairro.alterou", "bairro", id, atual, depois),
  );
  const mensagem = depois.ativo !== atual.ativo ? (depois.ativo ? "Bairro atendido de novo." : "Bairro tirado das entregas.") : "Frete do bairro salvo.";
  return c.json({ ok: true, auditoria_id: auditoriaId, mensagem: `${mensagem} O site atualiza em até 1 minuto.` });
});

// ---------- Equipe ----------

interface Membro {
  email: string;
  nome: string;
  perfil: "dona" | "admin";
  ativo: number;
}

configuracoes.get("/equipe", async (c) => {
  const { results } = await c.env.DB.prepare("SELECT email, nome, perfil, ativo, criado_em FROM usuarios ORDER BY ativo DESC, nome").all();
  return c.json({ membros: results, eu: c.get("usuario").email });
});

const esquemaNovoMembro = z.object({
  email: z.string().trim().toLowerCase().email("E-mail inválido.").max(120),
  nome: z.string().trim().min(2, "Escreva o nome.").max(60),
  perfil: z.enum(["dona", "admin"]),
});

configuracoes.post("/equipe", corpo(esquemaNovoMembro), async (c) => {
  const d = c.req.valid("json");
  const db = c.env.DB;
  const existe = await db.prepare("SELECT 1 AS x FROM usuarios WHERE email = ?").bind(d.email).first();
  if (existe) return c.json<ErroApi>({ erro: "Esse e-mail já está na equipe." }, 409);
  const { auditoriaId } = await criarComAuditoria(
    db,
    db.prepare("INSERT INTO usuarios (email, nome, perfil) VALUES (?, ?, ?)").bind(d.email, d.nome, d.perfil),
    auditar(db, c.get("usuario").email, "equipe.criou", "usuario", d.email, null, d),
  );
  return c.json({ ok: true, auditoria_id: auditoriaId, mensagem: `${d.nome} entrou na equipe. Falta liberar o mesmo e-mail no login da Cloudflare.` }, 201);
});

configuracoes.patch(
  "/equipe/:email",
  corpo(z.object({ nome: z.string().trim().min(2, "Escreva o nome.").max(60), perfil: z.enum(["dona", "admin"]), ativo: z.boolean() }).partial()),
  async (c) => {
    const email = decodeURIComponent(c.req.param("email")).toLowerCase();
    const d = c.req.valid("json");
    const db = c.env.DB;
    const usuario = c.get("usuario").email;
    const atual = await db.prepare("SELECT email, nome, perfil, ativo FROM usuarios WHERE email = ?").bind(email).first<Membro>();
    if (!atual) return c.json<ErroApi>({ erro: "Pessoa não encontrada na equipe." }, 404);
    const depois = { nome: d.nome ?? atual.nome, perfil: d.perfil ?? atual.perfil, ativo: d.ativo === undefined ? atual.ativo : d.ativo ? 1 : 0 };
    if (depois.nome === atual.nome && depois.perfil === atual.perfil && depois.ativo === atual.ativo) return c.json({ ok: true, auditoria_id: 0, mensagem: "Nada mudou." });
    if (atual.email.toLowerCase() === usuario.toLowerCase() && depois.ativo === 0) {
      return c.json<ErroApi>({ erro: "Você não pode tirar o próprio acesso. Peça para outra pessoa da equipe." }, 400);
    }
    const auditoriaId = await gravarComAuditoria(
      db,
      [db.prepare("UPDATE usuarios SET nome = ?, perfil = ?, ativo = ? WHERE email = ?").bind(depois.nome, depois.perfil, depois.ativo, email)],
      auditar(db, usuario, "equipe.alterou", "usuario", email, { nome: atual.nome, perfil: atual.perfil, ativo: atual.ativo }, depois),
    );
    const mensagem = depois.ativo !== atual.ativo ? (depois.ativo ? `${depois.nome} voltou para a equipe.` : `${depois.nome} perdeu o acesso ao painel.`) : "Salvo.";
    return c.json({ ok: true, auditoria_id: auditoriaId, mensagem });
  },
);

export default configuracoes;
