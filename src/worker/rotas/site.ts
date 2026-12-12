// API da tela "Site" (fase F5b): pausar a loja, aviso do topo, dados da loja, regras de venda,
// depoimentos e modo demonstração. Tudo auditado e com desfazer.
import { Hono } from "hono";
import { zValidator } from "@hono/zod-validator";
import { z, type ZodType } from "zod";
import { auditar, criarComAuditoria, gravarComAuditoria, ID_RECEM_CRIADO } from "../auditoria";
import { dadosDoSite, diferencas, gravarMudancaSite, lerConfigSite, parecaExemplo, type MudancaSite } from "../config-site";
import type { Contexto } from "../tipos";
import type { ErroApi } from "../../compartilhado/tipos";

const site = new Hono<Contexto>();

function corpo<T extends ZodType>(esquema: T) {
  return zValidator("json", esquema, (r, c) => {
    if (!r.success) return c.json<ErroApi>({ erro: r.error.issues[0]?.message ?? "Dados inválidos." }, 400);
  });
}

const textoCurto = (max: number) => z.string().trim().max(max, `Use até ${max} letras.`);

const esquemaSite = z
  .object({
    pausada: z.boolean(),
    mensagemPausa: textoCurto(160),
    aviso: z
      .object({
        texto: z.string().trim().min(3, "Escreva o texto do aviso.").max(120, "Aviso longo demais (até 120 letras)."),
        ate: z
          .string()
          .regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?-03:00$/, "Data do fim do aviso inválida.")
          .nullable(),
      })
      .nullable(),
    loja: z
      .object({
        endereco: textoCurto(160),
        email: z.union([z.literal(""), z.string().trim().email("E-mail inválido.").max(120)]),
        tipo: textoCurto(120),
      })
      .partial(),
    cartaoOnlineAcrescimo: z.number().min(0, "O acréscimo não pode ser negativo.").max(15, "Acréscimo alto demais (até 15%)."),
    atacadoMinimo: z.number().int().min(2, "O atacado precisa de pelo menos 2 peças.").max(20, "Mínimo do atacado alto demais."),
    whatsapp: z.string().regex(/^55\d{10,11}$/, "WhatsApp inválido: use 55, o DDD e o número, só dígitos (ex.: 5591920081828)."),
    demonstracao: z.boolean(),
  })
  .partial();

/** Mensagem do aviso de "Salvo", conforme o que mudou. */
function mensagemDa(depois: MudancaSite): string {
  if (depois.pausada === true) return "Loja pausada: o site para de vender em até 1 minuto.";
  if (depois.pausada === false) return "Loja reaberta: o site volta a vender em até 1 minuto.";
  if (depois.demonstracao === false) return "Demonstração desligada: o site mostra os dados reais em até 1 minuto.";
  if (depois.demonstracao === true) return "Demonstração ligada de novo.";
  if ("aviso" in depois) return depois.aviso ? "Aviso salvo: aparece no site em até 1 minuto." : "Aviso tirado do site.";
  return "Salvo. Aparece no site em até 1 minuto.";
}

site.get("/site", async (c) => {
  const db = c.env.DB;
  const [lidos, depoimentos] = await Promise.all([
    lerConfigSite(db),
    db.prepare("SELECT id, nome, texto, ativo, exemplo, ordem FROM depoimentos ORDER BY ordem, id").all(),
  ]);
  return c.json({ ...dadosDoSite(lidos), depoimentos: depoimentos.results });
});

site.patch("/site", corpo(esquemaSite), async (c) => {
  const db = c.env.DB;
  const lidos = await lerConfigSite(db);
  const atual = dadosDoSite(lidos);
  const { antes, depois } = diferencas(atual, c.req.valid("json") as MudancaSite);
  if (Object.keys(depois).length === 0) return c.json({ ok: true, auditoria_id: 0, mensagem: "Nada mudou." });

  // Com a demonstração desligada, o site mostra endereço e e-mail como reais.
  const fica = { ...atual, ...depois, loja: { ...atual.loja, ...depois.loja } };
  if (!fica.demonstracao) {
    if (!fica.loja.endereco || parecaExemplo(fica.loja.endereco)) {
      return c.json<ErroApi>({ erro: "Antes de desligar a demonstração, troque o endereço de exemplo pelo endereço real da loja." }, 400);
    }
    if (parecaExemplo(fica.loja.email)) return c.json<ErroApi>({ erro: "Troque o e-mail de exemplo pelo real, ou deixe em branco." }, 400);
  }

  const auditoriaId = await gravarComAuditoria(
    db,
    gravarMudancaSite(db, lidos, depois),
    auditar(db, c.get("usuario").email, "configuracao.alterou", "configuracao", "site", antes, depois),
  );
  return c.json({ ok: true, auditoria_id: auditoriaId, mensagem: mensagemDa(depois) });
});

// ---------- Depoimentos ----------

const esquemaDepoimento = z.object({
  nome: z.string().trim().min(2, "Escreva o nome de quem deu o depoimento.").max(40),
  texto: z.string().trim().min(10, "Depoimento curto demais.").max(300, "Depoimento longo demais (até 300 letras)."),
});

site.post("/depoimentos", corpo(esquemaDepoimento), async (c) => {
  const { nome, texto } = c.req.valid("json");
  const db = c.env.DB;
  const ordem = ((await db.prepare("SELECT MAX(ordem) AS m FROM depoimentos").first<number>("m")) ?? 0) + 1;
  const { auditoriaId } = await criarComAuditoria(
    db,
    db.prepare("INSERT INTO depoimentos (nome, texto, ordem) VALUES (?, ?, ?)").bind(nome, texto, ordem),
    auditar(db, c.get("usuario").email, "depoimento.criou", "depoimento", ID_RECEM_CRIADO, null, { nome, texto }),
  );
  return c.json({ ok: true, auditoria_id: auditoriaId, mensagem: "Depoimento adicionado." }, 201);
});

site.patch("/depoimentos/:id", corpo(esquemaDepoimento.partial().extend({ ativo: z.boolean().optional() })), async (c) => {
  const id = Number(c.req.param("id"));
  const d = c.req.valid("json");
  const db = c.env.DB;
  const atual = await db.prepare("SELECT nome, texto, ativo, exemplo FROM depoimentos WHERE id = ?").bind(id).first<{ nome: string; texto: string; ativo: number; exemplo: number }>();
  if (!atual) return c.json<ErroApi>({ erro: "Depoimento não encontrado." }, 404);
  if (atual.exemplo && (d.nome !== undefined || d.texto !== undefined)) {
    return c.json<ErroApi>({ erro: "Depoimento de exemplo não pode ser editado. Adicione um novo com o texto real." }, 400);
  }
  const depois = { nome: d.nome ?? atual.nome, texto: d.texto ?? atual.texto, ativo: d.ativo === undefined ? atual.ativo : d.ativo ? 1 : 0 };
  const auditoriaId = await gravarComAuditoria(
    db,
    [db.prepare("UPDATE depoimentos SET nome = ?, texto = ?, ativo = ? WHERE id = ?").bind(depois.nome, depois.texto, depois.ativo, id)],
    auditar(db, c.get("usuario").email, "depoimento.alterou", "depoimento", id, { nome: atual.nome, texto: atual.texto, ativo: atual.ativo }, depois),
  );
  return c.json({ ok: true, auditoria_id: auditoriaId, mensagem: depois.ativo ? "Depoimento salvo." : "Depoimento escondido do site." });
});

export default site;
