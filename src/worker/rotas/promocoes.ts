// API das promoções (F5c). Nada se apaga: encerrar é desativar. Auditado, com desfazer.
import { Hono } from "hono";
import { zValidator } from "@hono/zod-validator";
import { z, type ZodType } from "zod";
import { auditar, criarComAuditoria, gravarComAuditoria, ID_RECEM_CRIADO } from "../auditoria";
import { hojeBelem } from "../../compartilhado/datas";
import { situacaoPromocao, type Promocao } from "../../compartilhado/promocoes";
import type { Contexto } from "../tipos";
import type { ErroApi } from "../../compartilhado/tipos";

const promocoes = new Hono<Contexto>();

function corpo<T extends ZodType>(esquema: T) {
  return zValidator("json", esquema, (r, c) => {
    if (!r.success) return c.json<ErroApi>({ erro: r.error.issues[0]?.message ?? "Dados inválidos." }, 400);
  });
}

const dia = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use uma data válida.");

const campos = z.object({
  nome: z.string().trim().min(3, "Dê um nome para a promoção.").max(60, "Nome longo demais (até 60 letras)."),
  tipo: z.enum(["percentual", "valor", "frete_gratis"]),
  alvo_tipo: z.enum(["tudo", "produto", "categoria", "bairro", "regiao"]),
  alvo: z.string().trim().max(80).nullable(),
  /** valor: centavos; percentual: centésimos de ponto (1000 = 10%). */
  valor: z.number().int("Valor inválido.").min(0, "O valor não pode ser negativo."),
  inicio: dia,
  fim: dia,
});

type Campos = z.infer<typeof campos>;

/** Confere o que um campo isolado não pega. Devolve a mensagem de erro, se houver. */
async function conferir(db: D1Database, p: Campos): Promise<string | null> {
  if (p.fim < p.inicio) return "A promoção não pode acabar antes de começar.";
  if (p.tipo === "percentual" && (p.valor < 100 || p.valor > 7000)) return "A porcentagem fica entre 1% e 70%.";
  if (p.tipo === "valor" && p.valor < 100) return "O desconto em reais precisa ser de pelo menos R$ 1,00.";
  if (p.alvo_tipo === "tudo") return null;
  if (!p.alvo) return "Escolha para quem a promoção vale.";
  const consultas: Record<string, string> = {
    produto: "SELECT 1 AS x FROM produtos WHERE id = ?",
    categoria: "SELECT 1 AS x FROM categorias WHERE nome = ?",
    bairro: "SELECT 1 AS x FROM bairros WHERE nome = ?",
    regiao: "SELECT 1 AS x FROM bairros WHERE regiao = ?",
  };
  const existe = await db.prepare(consultas[p.alvo_tipo]!).bind(p.alvo).first();
  return existe ? null : `Não achei ${p.alvo_tipo === "produto" ? "esse produto" : p.alvo_tipo === "categoria" ? "essa categoria" : p.alvo_tipo === "bairro" ? "esse bairro" : "essa região"}.`;
}

const normalizar = (p: Campos): Campos => ({ ...p, alvo: p.alvo_tipo === "tudo" ? null : p.alvo, valor: p.tipo === "frete_gratis" ? 0 : p.valor });

promocoes.get("/promocoes", async (c) => {
  const db = c.env.DB;
  const hoje = hojeBelem();
  const [lista, produtos, categorias, bairros] = await db.batch([
    db.prepare("SELECT id, nome, tipo, alvo_tipo, alvo, valor, inicio, fim, ativa FROM promocoes ORDER BY ativa DESC, fim DESC, id DESC"),
    db.prepare("SELECT id, nome FROM produtos WHERE ativo = 1 ORDER BY nome"),
    db.prepare("SELECT nome FROM categorias WHERE ativa = 1 ORDER BY ordem, id"),
    db.prepare("SELECT DISTINCT regiao FROM bairros WHERE ativo = 1 ORDER BY regiao"),
  ]);
  const bairrosLista = await db.prepare("SELECT nome FROM bairros WHERE ativo = 1 ORDER BY nome").all<{ nome: string }>();
  return c.json({
    hoje,
    promocoes: (lista!.results as unknown as Promocao[]).map((p) => ({ ...p, situacao: situacaoPromocao(p, hoje) })),
    opcoes: {
      produtos: produtos!.results,
      categorias: (categorias!.results as { nome: string }[]).map((x) => x.nome),
      regioes: (bairros!.results as { regiao: string }[]).map((x) => x.regiao),
      bairros: [...new Set(bairrosLista.results.map((x) => x.nome))],
    },
  });
});

promocoes.post("/promocoes", corpo(campos), async (c) => {
  const db = c.env.DB;
  const usuario = c.get("usuario").email;
  const p = normalizar(c.req.valid("json"));
  const erro = await conferir(db, p);
  if (erro) return c.json<ErroApi>({ erro }, 400);
  const { auditoriaId } = await criarComAuditoria(
    db,
    db
      .prepare("INSERT INTO promocoes (nome, tipo, alvo_tipo, alvo, valor, inicio, fim, criado_por) VALUES (?, ?, ?, ?, ?, ?, ?, ?)")
      .bind(p.nome, p.tipo, p.alvo_tipo, p.alvo, p.valor, p.inicio, p.fim, usuario),
    auditar(db, usuario, "promocao.criou", "promocao", ID_RECEM_CRIADO, null, p),
  );
  return c.json({ ok: true, auditoria_id: auditoriaId, mensagem: "Promoção criada. Ela já aparece como sugestão ao lançar venda aqui no painel." }, 201);
});

promocoes.patch("/promocoes/:id", corpo(campos.extend({ ativa: z.boolean() }).partial()), async (c) => {
  const id = Number(c.req.param("id"));
  const db = c.env.DB;
  const usuario = c.get("usuario").email;
  const d = c.req.valid("json");
  const atual = await db.prepare("SELECT nome, tipo, alvo_tipo, alvo, valor, inicio, fim, ativa FROM promocoes WHERE id = ?").bind(id).first<Campos & { ativa: number }>();
  if (!atual) return c.json<ErroApi>({ erro: "Promoção não encontrada." }, 404);
  const { ativa, ...resto } = d;
  const depois = { ...normalizar({ ...atual, ...resto }), ativa: ativa === undefined ? atual.ativa : ativa ? 1 : 0 };
  const antes = { ...atual };
  if (JSON.stringify(antes) === JSON.stringify(depois)) return c.json({ ok: true, auditoria_id: 0, mensagem: "Nada mudou." });
  const erro = await conferir(db, depois);
  if (erro) return c.json<ErroApi>({ erro }, 400);
  const auditoriaId = await gravarComAuditoria(
    db,
    [db.prepare("UPDATE promocoes SET nome = ?, tipo = ?, alvo_tipo = ?, alvo = ?, valor = ?, inicio = ?, fim = ?, ativa = ? WHERE id = ?").bind(depois.nome, depois.tipo, depois.alvo_tipo, depois.alvo, depois.valor, depois.inicio, depois.fim, depois.ativa, id)],
    auditar(db, usuario, "promocao.alterou", "promocao", id, antes, depois),
  );
  const mensagem = depois.ativa !== atual.ativa ? (depois.ativa ? "Promoção ligada." : "Promoção pausada.") : "Promoção salva.";
  return c.json({ ok: true, auditoria_id: auditoriaId, mensagem });
});

export default promocoes;
