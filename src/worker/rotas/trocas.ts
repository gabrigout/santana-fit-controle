// Trocas, devoluções e crédito na loja (fase F6b). Sempre a partir de um pedido pago.
// Nada é apagado: o pedido continua como foi vendido e a troca fica registrada à parte,
// mexendo no estoque pelos movimentos (tipos 'troca' e 'devolucao').
import { Hono } from "hono";
import { zValidator } from "@hono/zod-validator";
import { z, type ZodType } from "zod";
import { auditar, gravarComAuditoria, ID_RECEM_CRIADO } from "../auditoria";
import type { Contexto } from "../tipos";
import type { ErroApi } from "../../compartilhado/tipos";
import { mesAtualBelem, mesValido, nomeDoMes } from "../../compartilhado/datas";
import { valorDaTroca, type ItemTroca, type Troca, type TipoTroca } from "../../compartilhado/trocas";

const trocas = new Hono<Contexto>();

function corpo<T extends ZodType>(esquema: T) {
  return zValidator("json", esquema, (r, c) => {
    if (!r.success) return c.json<ErroApi>({ erro: r.error.issues[0]?.message ?? "Dados inválidos." }, 400);
  });
}
const erro = (c: { json: (b: ErroApi, s: 400 | 404 | 409) => Response }, status: 400 | 404 | 409, msg: string) => c.json({ erro: msg }, status);

interface LinhaTroca {
  id: number;
  pedido_id: number;
  order_nsu?: string;
  tipo: TipoTroca;
  motivo: string;
  valor_centavos: number;
  itens: string;
  criado_por: string;
  criado_em: string;
}

function paraTroca(l: LinhaTroca): Troca {
  const itens = JSON.parse(l.itens) as { volta?: ItemTroca[]; sai?: ItemTroca[] };
  return { id: l.id, pedido_id: l.pedido_id, order_nsu: l.order_nsu, tipo: l.tipo, motivo: l.motivo, valor_centavos: l.valor_centavos, volta: itens.volta ?? [], sai: itens.sai ?? [], criado_por: l.criado_por, criado_em: l.criado_em };
}

/** Quanto de cada variação do pedido já voltou em trocas anteriores. */
async function jaDevolvido(db: D1Database, pedidoId: number) {
  const { results } = await db.prepare("SELECT itens FROM trocas WHERE pedido_id = ?").bind(pedidoId).all<{ itens: string }>();
  const mapa = new Map<number, number>();
  for (const r of results) for (const i of (JSON.parse(r.itens) as { volta?: ItemTroca[] }).volta ?? []) mapa.set(i.variacao_id, (mapa.get(i.variacao_id) ?? 0) + i.qtd);
  return mapa;
}

trocas.get("/pedidos/:id/trocas", async (c) => {
  const id = Number(c.req.param("id"));
  const db = c.env.DB;
  const { results } = await db.prepare("SELECT id, pedido_id, tipo, motivo, valor_centavos, itens, criado_por, criado_em FROM trocas WHERE pedido_id = ? ORDER BY id DESC").bind(id).all<LinhaTroca>();
  const vendidos = await db
    .prepare("SELECT variacao_id, nome_snapshot AS nome, variacao_snapshot AS variacao, SUM(qtd) AS qtd, MAX(unit_centavos) AS unit_centavos FROM pedido_itens WHERE pedido_id = ? AND variacao_id IS NOT NULL GROUP BY variacao_id")
    .bind(id)
    .all<{ variacao_id: number; nome: string; variacao: string | null; qtd: number; unit_centavos: number }>();
  const devolvido = await jaDevolvido(db, id);
  return c.json({
    trocas: results.map(paraTroca),
    /** O que ainda pode voltar: vendido menos o que já voltou. */
    podem_voltar: vendidos.results
      .map((v) => ({ variacao_id: v.variacao_id, nome: v.nome, variacao: v.variacao ?? "", unit_centavos: v.unit_centavos, qtd: v.qtd - (devolvido.get(v.variacao_id) ?? 0) }))
      .filter((v) => v.qtd > 0),
  });
});

const itemVolta = z.object({ variacao_id: z.number().int().positive(), qtd: z.number().int().min(1).max(50), repor: z.boolean().default(true) });
const itemSai = z.object({ variacao_id: z.number().int().positive(), qtd: z.number().int().min(1).max(50) });

trocas.post(
  "/pedidos/:id/trocas",
  corpo(
    z.object({
      tipo: z.enum(["troca", "devolucao", "credito"]),
      motivo: z.string().trim().min(3, "Diga o motivo.").max(200, "Use até 200 letras."),
      volta: z.array(itemVolta).min(1, "Escolha ao menos uma peça que volta.").max(30),
      sai: z.array(itemSai).max(30).default([]),
    }),
  ),
  async (c) => {
    const pedidoId = Number(c.req.param("id"));
    const d = c.req.valid("json");
    const db = c.env.DB;
    const usuario = c.get("usuario").email;
    if (d.tipo === "troca" && d.sai.length === 0) return erro(c, 400, "Escolha a peça nova que a cliente leva.");
    if (d.tipo !== "troca" && d.sai.length > 0) return erro(c, 400, "Só a troca leva peça nova.");

    const p = await db.prepare("SELECT order_nsu, status_logistica, status_pagamento FROM pedidos WHERE id = ?").bind(pedidoId).first<{ order_nsu: string; status_logistica: string; status_pagamento: string }>();
    if (!p) return erro(c, 404, "Pedido não encontrado.");
    if (p.status_logistica === "cancelado") return erro(c, 409, "Pedido cancelado não tem troca.");
    if (p.status_pagamento !== "pago") return erro(c, 409, "Só dá para trocar ou devolver um pedido já pago.");

    // Peças que voltam: precisam ter sido vendidas neste pedido e não ter voltado antes.
    const { results: vendidos } = await db
      .prepare("SELECT variacao_id, nome_snapshot, variacao_snapshot, SUM(qtd) AS qtd, MAX(unit_centavos) AS unit FROM pedido_itens WHERE pedido_id = ? AND variacao_id IS NOT NULL GROUP BY variacao_id")
      .bind(pedidoId)
      .all<{ variacao_id: number; nome_snapshot: string; variacao_snapshot: string | null; qtd: number; unit: number }>();
    const porVariacao = new Map(vendidos.map((v) => [v.variacao_id, v]));
    const devolvido = await jaDevolvido(db, pedidoId);
    const pedido = new Map<number, number>();
    for (const i of d.volta) pedido.set(i.variacao_id, (pedido.get(i.variacao_id) ?? 0) + i.qtd);
    const volta: ItemTroca[] = [];
    for (const i of d.volta) {
      const v = porVariacao.get(i.variacao_id);
      if (!v) return erro(c, 400, "Essa peça não está neste pedido.");
      const resta = v.qtd - (devolvido.get(i.variacao_id) ?? 0);
      if ((pedido.get(i.variacao_id) ?? 0) > resta) return erro(c, 409, resta > 0 ? `De ${v.nome_snapshot} só ${resta === 1 ? "pode voltar 1 peça" : `podem voltar ${resta} peças`}.` : `${v.nome_snapshot} já voltou por inteiro.`);
      volta.push({ variacao_id: i.variacao_id, nome: v.nome_snapshot, variacao: v.variacao_snapshot ?? "", qtd: i.qtd, unit_centavos: v.unit, repor: i.repor });
    }

    // Peças que saem: variação ativa de produto ativo, pelo preço de tabela (varejo).
    const sai: ItemTroca[] = [];
    for (const i of d.sai) {
      const v = await db
        .prepare("SELECT v.id, v.tamanho, v.cor, p.nome, p.preco_centavos FROM variacoes v JOIN produtos p ON p.id = v.produto_id WHERE v.id = ? AND v.ativo = 1 AND p.ativo = 1")
        .bind(i.variacao_id)
        .first<{ id: number; tamanho: string; cor: string; nome: string; preco_centavos: number }>();
      if (!v) return erro(c, 400, "A peça nova não está disponível.");
      sai.push({ variacao_id: v.id, nome: v.nome, variacao: [v.tamanho, v.cor].filter(Boolean).join(" · "), qtd: i.qtd, unit_centavos: v.preco_centavos });
    }

    const valor = valorDaTroca(d.tipo, volta, sai);
    const tipoMov = d.tipo === "troca" ? "troca" : "devolucao";
    const mudancas: D1PreparedStatement[] = [];
    for (const i of volta.filter((x) => x.repor !== false)) {
      mudancas.push(db.prepare("UPDATE variacoes SET estoque = estoque + ? WHERE id = ? AND estoque IS NOT NULL").bind(i.qtd, i.variacao_id));
      mudancas.push(
        db.prepare("INSERT INTO movimentos_estoque (variacao_id, tipo, qtd, motivo, pedido_id, criado_por) VALUES (?, ?, ?, ?, ?, ?)").bind(i.variacao_id, tipoMov, i.qtd, `${d.tipo === "troca" ? "Troca" : "Devolução"} ${p.order_nsu}: ${d.motivo}`, pedidoId, usuario),
      );
    }
    for (const i of sai) {
      mudancas.push(db.prepare("UPDATE variacoes SET estoque = estoque - ? WHERE id = ? AND estoque IS NOT NULL").bind(i.qtd, i.variacao_id));
      mudancas.push(
        db.prepare("INSERT INTO movimentos_estoque (variacao_id, tipo, qtd, motivo, pedido_id, criado_por) VALUES (?, 'troca', ?, ?, ?, ?)").bind(i.variacao_id, -i.qtd, `Troca ${p.order_nsu}: peça nova`, pedidoId, usuario),
      );
    }
    // O registro da troca vem por último para o auditar() pegar o id certo.
    mudancas.push(
      db.prepare("INSERT INTO trocas (pedido_id, itens, motivo, tipo, valor_centavos, criado_por) VALUES (?, ?, ?, ?, ?, ?)").bind(pedidoId, JSON.stringify({ volta, sai }), d.motivo, d.tipo, valor, usuario),
    );
    await gravarComAuditoria(db, mudancas, auditar(db, usuario, "troca.criou", "troca", ID_RECEM_CRIADO, null, { pedido: p.order_nsu, tipo: d.tipo, motivo: d.motivo, valor_centavos: valor }));

    const repostas = volta.filter((x) => x.repor !== false).reduce((s, x) => s + x.qtd, 0);
    return c.json({
      ok: true,
      auditoria_id: 0,
      mensagem: `${d.tipo === "troca" ? "Troca" : d.tipo === "credito" ? "Crédito" : "Devolução"} registrada.${repostas ? ` ${repostas} ${repostas === 1 ? "peça voltou" : "peças voltaram"} ao estoque.` : ""}`,
    });
  },
);

// Resumo do mês para o Relatórios.
trocas.get("/trocas", async (c) => {
  const mes = c.req.query("mes") ?? mesAtualBelem();
  if (!mesValido(mes)) return c.json<ErroApi>({ erro: "Mês inválido." }, 400);
  const { results } = await c.env.DB
    .prepare(
      `SELECT t.id, t.pedido_id, p.order_nsu, t.tipo, t.motivo, t.valor_centavos, t.itens, t.criado_por, t.criado_em
         FROM trocas t JOIN pedidos p ON p.id = t.pedido_id
        WHERE substr(datetime(t.criado_em, '-3 hours'), 1, 7) = ? ORDER BY t.id DESC`,
    )
    .bind(mes)
    .all<LinhaTroca>();
  const lista = results.map(paraTroca);
  const total = (tipo: TipoTroca) => lista.filter((t) => t.tipo === tipo).reduce((s, t) => s + t.valor_centavos, 0);
  return c.json({
    mes,
    nomeMes: nomeDoMes(mes),
    trocas: lista,
    totais: {
      quantidade: lista.length,
      devolvido_centavos: total("devolucao"),
      credito_centavos: total("credito"),
      diferenca_centavos: total("troca"),
    },
  });
});

export default trocas;
