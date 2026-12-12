// API de despesas, contas a pagar, taxas da maquininha e financeiro do mês (fase F3).
import { Hono } from "hono";
import { zValidator } from "@hono/zod-validator";
import { z, type ZodType } from "zod";
import { auditar, gravarComAuditoria, type LinhaAuditoria } from "../auditoria";
import { baseFinanceira, PEDIDO_VALIDO } from "../consultas";
import type { Contexto } from "../tipos";
import { hojeBelem, mesAnterior, mesAtualBelem, mesValido, nomeDoMes } from "../../compartilhado/datas";
import {
  CATEGORIAS_DESPESA, diasDoMes, lerTaxas, METODOS, montarDemonstrativo,
  type DiaFinanceiro, type Despesa, type Financeiro, type MaisVendido, type PorPagamento, type TaxasPagamento,
} from "../../compartilhado/financeiro";
import { formatarReal } from "../../compartilhado/dinheiro";
import type { ErroApi } from "../../compartilhado/tipos";

const financeiro = new Hono<Contexto>();
const AGORA = "strftime('%Y-%m-%dT%H:%M:%fZ', 'now')";
const DATA = /^\d{4}-\d{2}-\d{2}$/;

function corpo<T extends ZodType>(esquema: T) {
  return zValidator("json", esquema, (r, c) => {
    if (!r.success) return c.json<ErroApi>({ erro: r.error.issues[0]?.message ?? "Dados inválidos." }, 400);
  });
}
const erro = (c: { json: (b: ErroApi, s: 400 | 404 | 409) => Response }, status: 400 | 404 | 409, msg: string) => c.json({ erro: msg }, status);
const mesDaConsulta = (m: string | undefined) => (m && mesValido(m) ? m : mesAtualBelem());

// ---------- Taxas da maquininha ----------

export async function taxasDaLoja(db: D1Database): Promise<TaxasPagamento> {
  const valor = await db.prepare("SELECT valor FROM configuracoes WHERE chave = 'taxas_pagamento'").first<string>("valor");
  return lerTaxas(valor);
}

const taxa = z.number().int("Use no máximo duas casas.").min(0, "A taxa não pode ser negativa.").max(3000, "Taxa acima de 30%: confira o número.").nullable();
const esquemaTaxas = z.object({ pix: taxa, dinheiro: taxa, debito: taxa, credito: taxa });

financeiro.get("/financeiro/taxas", async (c) => c.json(await taxasDaLoja(c.env.DB)));

financeiro.put("/financeiro/taxas", corpo(esquemaTaxas), async (c) => {
  const db = c.env.DB;
  const usuario = c.get("usuario").email;
  const antes = await taxasDaLoja(db);
  const depois: TaxasPagamento = c.req.valid("json");
  if (METODOS.every((m) => antes[m] === depois[m])) return c.json({ ok: true, auditoria_id: 0, mensagem: "Nada mudou." });
  const auditoriaId = await gravarComAuditoria(
    db,
    [gravarTaxas(db, depois, usuario)],
    auditar(db, usuario, "taxas.alterou", "configuracao", "taxas_pagamento", antes, depois),
  );
  return c.json({ ok: true, auditoria_id: auditoriaId, mensagem: "Taxas salvas. Valem para as próximas vendas." });
});

function gravarTaxas(db: D1Database, taxas: TaxasPagamento, usuario: string) {
  return db
    .prepare(
      `INSERT INTO configuracoes (chave, valor, atualizado_por) VALUES ('taxas_pagamento', ?, ?)
       ON CONFLICT (chave) DO UPDATE SET valor = excluded.valor, atualizado_por = excluded.atualizado_por, atualizado_em = ${AGORA}`,
    )
    .bind(JSON.stringify(taxas), usuario);
}

// ---------- Despesas ----------

const textoOpcional = (max: number) =>
  z.string().trim().max(max, `Use até ${max} letras.`).transform((v) => (v === "" ? null : v)).nullable().optional();
const data = (msg: string) => z.string().regex(DATA, msg);

const camposDespesa = {
  data: data("Data inválida."),
  categoria: z.enum(CATEGORIAS_DESPESA as [string, ...string[]], { message: "Escolha a categoria." }),
  descricao: z.string().trim().min(2, "Diga o que foi a despesa.").max(120, "Use até 120 letras."),
  valor_centavos: z.number().int().min(1, "Digite o valor.").max(10_000_000, "Valor alto demais: confira."),
  fornecedor: textoOpcional(80),
  vencimento: data("Vencimento inválido.").nullable().optional(),
  pago: z.boolean(),
};

const esquemaNova = z.object({
  ...camposDespesa,
  data: camposDespesa.data.optional(),
  // Compra de mercadoria pode já dar entrada no estoque.
  estoque: z
    .array(
      z.object({
        variacao_id: z.number().int(),
        qtd: z.number().int().min(1, "Quantidade inválida.").max(1000, "Quantidade alta demais."),
        custo_unit_centavos: z.number().int().min(0).max(1_000_000).nullable().optional(),
      }),
    )
    .max(60, "Itens demais numa compra só.")
    .optional(),
});

const SELECT_DESPESA = `
  SELECT d.id, d.data, d.categoria, d.descricao, d.valor_centavos, d.fornecedor, d.vencimento, d.pago, d.pago_em,
         d.criado_por, d.criado_em, d.cancelado_em,
         (SELECT COALESCE(SUM(m.qtd), 0) FROM movimentos_estoque m WHERE m.despesa_id = d.id AND m.tipo = 'entrada') AS pecas_estoque
  FROM despesas d`;

export type DespesaLista = Despesa & { pecas_estoque: number };

financeiro.get("/despesas", async (c) => {
  const mes = mesDaConsulta(c.req.query("mes"));
  const db = c.env.DB;
  const [doMes, contas] = await db.batch([
    db.prepare(`${SELECT_DESPESA} WHERE substr(d.data, 1, 7) = ? ORDER BY d.data DESC, d.id DESC`).bind(mes),
    db.prepare(`${SELECT_DESPESA} WHERE d.pago = 0 AND d.cancelado_em IS NULL ORDER BY d.vencimento IS NULL, d.vencimento, d.id`),
  ]);
  return c.json({ mes, nomeMes: nomeDoMes(mes), despesas: doMes!.results as DespesaLista[], contas: contas!.results as DespesaLista[] });
});

financeiro.post("/despesas", corpo(esquemaNova), async (c) => {
  const d = c.req.valid("json");
  const db = c.env.DB;
  const usuario = c.get("usuario").email;
  const hoje = hojeBelem();
  const dia = d.data ?? hoje;
  if (dia > hoje) return erro(c, 400, "A data da despesa não pode ser no futuro. Para conta futura, use o vencimento.");
  const entradas = d.estoque ?? [];
  if (entradas.length && d.categoria !== "mercadoria") return erro(c, 400, "Só compra de mercadoria dá entrada no estoque.");

  const despesaId = "(SELECT MAX(id) FROM despesas)";
  const mudancas: D1PreparedStatement[] = [
    db
      .prepare(
        `INSERT INTO despesas (data, categoria, descricao, valor_centavos, fornecedor, vencimento, pago, pago_em, criado_por)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .bind(dia, d.categoria, d.descricao, d.valor_centavos, d.fornecedor ?? null, d.pago ? null : (d.vencimento ?? null), d.pago ? 1 : 0, d.pago ? dia : null, usuario),
  ];

  // Entrada no estoque: soma ao que está contado (tamanho "não contado" passa a contar a partir daqui).
  const registroEstoque: { variacao_id: number; antes: number | null; depois: number }[] = [];
  if (entradas.length) {
    const ids = [...new Set(entradas.map((e) => e.variacao_id))];
    const { results } = await db
      .prepare(
        `SELECT v.id, v.estoque, v.tamanho, p.nome FROM variacoes v JOIN produtos p ON p.id = v.produto_id
         WHERE v.id IN (${ids.map(() => "?").join(",")})`,
      )
      .bind(...ids)
      .all<{ id: number; estoque: number | null }>();
    const porId = new Map(results.map((v) => [v.id, v]));
    if (ids.some((id) => !porId.has(id))) return erro(c, 400, "Um dos produtos não foi encontrado. Atualize a tela.");
    const somado = new Map<number, number>();
    for (const e of entradas) somado.set(e.variacao_id, (somado.get(e.variacao_id) ?? 0) + e.qtd);
    for (const [id, qtd] of somado) {
      const antes = porId.get(id)!.estoque;
      registroEstoque.push({ variacao_id: id, antes, depois: (antes ?? 0) + qtd });
      mudancas.push(db.prepare("UPDATE variacoes SET estoque = COALESCE(estoque, 0) + ? WHERE id = ?").bind(qtd, id));
    }
    for (const e of entradas) {
      mudancas.push(
        db
          .prepare(
            `INSERT INTO movimentos_estoque (variacao_id, tipo, qtd, motivo, fornecedor, custo_unit_centavos, despesa_id, criado_por)
             VALUES (?, 'entrada', ?, ?, ?, ?, ${despesaId}, ?)`,
          )
          .bind(e.variacao_id, e.qtd, `Compra: ${d.descricao}`, d.fornecedor ?? null, e.custo_unit_centavos ?? null, usuario),
      );
    }
  }

  const depois = { valor_centavos: d.valor_centavos, categoria: d.categoria, pago: d.pago, estoque: registroEstoque };
  const auditoriaId = await gravarComAuditoria(
    db,
    mudancas,
    db
      .prepare(`INSERT INTO auditoria (usuario_email, acao, entidade, entidade_id, antes, depois) VALUES (?, 'despesa.criou', 'despesa', CAST(${despesaId} AS TEXT), NULL, ?)`)
      .bind(usuario, JSON.stringify(depois)),
  );
  const id = await db.prepare("SELECT entidade_id FROM auditoria WHERE id = ?").bind(auditoriaId).first<string>("entidade_id");
  const pecas = registroEstoque.reduce((s, e) => s + e.depois - (e.antes ?? 0), 0);
  const mensagem =
    `Despesa de ${formatarReal(d.valor_centavos)} lançada${d.pago ? "" : " como conta a pagar"}.` +
    (pecas ? ` ${pecas} ${pecas === 1 ? "peça entrou" : "peças entraram"} no estoque.` : "");
  return c.json({ ok: true, auditoria_id: auditoriaId, id: Number(id), mensagem }, 201);
});

const esquemaEdicao = z.object(camposDespesa).partial();
const CAMPOS_DESPESA = ["data", "categoria", "descricao", "valor_centavos", "fornecedor", "vencimento", "pago", "pago_em"] as const;

financeiro.patch("/despesas/:id", corpo(esquemaEdicao), async (c) => {
  const id = Number(c.req.param("id"));
  const d = c.req.valid("json");
  const db = c.env.DB;
  const usuario = c.get("usuario").email;
  const atual = await db.prepare("SELECT * FROM despesas WHERE id = ?").bind(id).first<Despesa>();
  if (!atual) return erro(c, 404, "Despesa não encontrada.");
  if (atual.cancelado_em) return erro(c, 409, "Esta despesa foi cancelada. Desfaça o cancelamento para mudar.");
  const hoje = hojeBelem();
  if (d.data && d.data > hoje) return erro(c, 400, "A data da despesa não pode ser no futuro.");

  const novo: Record<string, unknown> = {};
  for (const k of ["data", "categoria", "descricao", "valor_centavos", "fornecedor", "vencimento"] as const) {
    if (d[k] !== undefined && d[k] !== atual[k]) novo[k] = d[k];
  }
  if (d.pago !== undefined && (d.pago ? 1 : 0) !== atual.pago) {
    novo.pago = d.pago ? 1 : 0;
    novo.pago_em = d.pago ? hoje : null;
  }
  const campos = Object.keys(novo);
  if (!campos.length) return c.json({ ok: true, auditoria_id: 0, mensagem: "Nada mudou." });
  const antes = Object.fromEntries(campos.map((k) => [k, atual[k as keyof Despesa]]));
  const auditoriaId = await gravarComAuditoria(
    db,
    [db.prepare(`UPDATE despesas SET ${campos.map((k) => `${k} = ?`).join(", ")} WHERE id = ?`).bind(...campos.map((k) => novo[k]), id)],
    auditar(db, usuario, "despesa.alterou", "despesa", id, antes, novo),
  );
  const mensagem = novo.pago === 1 ? `Conta de ${formatarReal(atual.valor_centavos)} marcada como paga.` : novo.pago === 0 ? "Voltou para contas a pagar." : "Despesa atualizada.";
  return c.json({ ok: true, auditoria_id: auditoriaId, mensagem });
});

financeiro.post("/despesas/:id/cancelar", async (c) => {
  const id = Number(c.req.param("id"));
  const db = c.env.DB;
  const usuario = c.get("usuario").email;
  const atual = await db.prepare(`${SELECT_DESPESA} WHERE d.id = ?`).bind(id).first<DespesaLista>();
  if (!atual) return erro(c, 404, "Despesa não encontrada.");
  if (atual.cancelado_em) return erro(c, 409, "Esta despesa já foi cancelada.");
  const auditoriaId = await gravarComAuditoria(
    db,
    [db.prepare(`UPDATE despesas SET cancelado_em = ${AGORA} WHERE id = ?`).bind(id)],
    auditar(db, usuario, "despesa.cancelou", "despesa", id, { cancelado_em: null }, { cancelado: true }),
  );
  const mensagem = atual.pecas_estoque
    ? "Despesa cancelada. As peças que entraram no estoque continuam lá: ajuste em Estoque se precisar."
    : "Despesa cancelada.";
  return c.json({ ok: true, auditoria_id: auditoriaId, mensagem });
});

/** Como desfazer as ações desta fase. Devolve as mudanças, ou uma mensagem quando não dá. */
export async function desfazerFinanceiro(
  db: D1Database,
  linha: LinhaAuditoria,
  usuario: string,
): Promise<D1PreparedStatement[] | string | null> {
  const antes = linha.antes ? (JSON.parse(linha.antes) as Record<string, unknown>) : {};
  const depois = linha.depois ? (JSON.parse(linha.depois) as Record<string, unknown>) : {};
  const alvo = Number(linha.entidade_id);
  switch (linha.acao) {
    case "despesa.criou": {
      const mudancas = [db.prepare(`UPDATE despesas SET cancelado_em = ${AGORA} WHERE id = ?`).bind(alvo)];
      for (const e of (depois.estoque as { variacao_id: number; antes: number | null; depois: number }[] | undefined) ?? []) {
        const agora = await db.prepare("SELECT estoque FROM variacoes WHERE id = ?").bind(e.variacao_id).first<number | null>("estoque");
        if (agora !== e.depois) return "O estoque mudou depois dessa compra (uma venda ou outro ajuste). Cancele a despesa e ajuste o estoque à mão.";
        mudancas.push(db.prepare("UPDATE variacoes SET estoque = ? WHERE id = ?").bind(e.antes, e.variacao_id));
        mudancas.push(
          db
            .prepare("INSERT INTO movimentos_estoque (variacao_id, tipo, qtd, motivo, despesa_id, criado_por) VALUES (?, 'ajuste', ?, 'Compra desfeita pelo painel', ?, ?)")
            .bind(e.variacao_id, (e.antes ?? 0) - e.depois, alvo, usuario),
        );
      }
      return mudancas;
    }
    case "despesa.alterou": {
      const campos = Object.keys(antes).filter((k) => (CAMPOS_DESPESA as readonly string[]).includes(k));
      return [db.prepare(`UPDATE despesas SET ${campos.map((k) => `${k} = ?`).join(", ")} WHERE id = ?`).bind(...campos.map((k) => antes[k]), alvo)];
    }
    case "despesa.cancelou":
      return [db.prepare("UPDATE despesas SET cancelado_em = NULL WHERE id = ?").bind(alvo)];
    case "taxas.alterou":
      return [gravarTaxas(db, lerTaxas(linha.antes), usuario)];
    default:
      return null;
  }
}

// ---------- Financeiro do mês ----------

financeiro.get("/financeiro", async (c) => {
  const mes = mesDaConsulta(c.req.query("mes"));
  const anteriorMes = mesAnterior(mes);
  const db = c.env.DB;
  const hoje = hojeBelem();
  const [atual, anterior, taxas, consultas] = await Promise.all([
    baseFinanceira(db, mes),
    baseFinanceira(db, anteriorMes),
    taxasDaLoja(db),
    db.batch([
      db.prepare(`SELECT data_venda AS dia, SUM(total_centavos) AS v FROM pedidos WHERE substr(data_venda, 1, 7) = ? AND ${PEDIDO_VALIDO} GROUP BY data_venda`).bind(mes),
      db.prepare("SELECT data AS dia, SUM(valor_centavos) AS v FROM despesas WHERE substr(data, 1, 7) = ? AND cancelado_em IS NULL GROUP BY data").bind(mes),
      db
        .prepare(
          `SELECT i.produto_id, COALESCE(pr.nome, i.nome_snapshot) AS nome, SUM(i.qtd) AS pecas, SUM(i.qtd * i.unit_centavos) AS total_centavos
           FROM pedido_itens i JOIN pedidos p ON p.id = i.pedido_id LEFT JOIN produtos pr ON pr.id = i.produto_id
           WHERE substr(p.data_venda, 1, 7) = ? AND p.${PEDIDO_VALIDO}
           GROUP BY COALESCE(i.produto_id, i.nome_snapshot) ORDER BY pecas DESC, total_centavos DESC, nome LIMIT 6`,
        )
        .bind(mes),
      db
        .prepare(
          `SELECT pg.metodo, COUNT(DISTINCT p.id) AS pedidos, SUM(p.total_centavos) AS total_centavos, SUM(p.taxa_pagamento_centavos) AS taxa_centavos
           FROM pedidos p JOIN pagamentos pg ON pg.pedido_id = p.id
           WHERE substr(p.data_venda, 1, 7) = ? AND p.${PEDIDO_VALIDO}
           GROUP BY pg.metodo ORDER BY total_centavos DESC`,
        )
        .bind(mes),
      db
        .prepare(
          `SELECT COUNT(*) AS quantidade, COALESCE(SUM(valor_centavos), 0) AS total_centavos,
                  COALESCE(SUM(vencimento < ?), 0) AS atrasadas, MIN(vencimento) AS proxima
           FROM despesas WHERE pago = 0 AND cancelado_em IS NULL`,
        )
        .bind(hoje),
    ]),
  ]);
  const [vendasDia, despesasDia, mais, pagamentos, contas] = consultas as D1Result<Record<string, unknown>>[];
  const dias = new Map<string, DiaFinanceiro>();
  const dia = (d: string) => dias.get(d) ?? dias.set(d, { dia: d, vendasCentavos: 0, despesasCentavos: 0 }).get(d)!;
  for (const r of vendasDia!.results as { dia: string; v: number }[]) dia(r.dia).vendasCentavos = r.v;
  for (const r of despesasDia!.results as { dia: string; v: number }[]) dia(r.dia).despesasCentavos = r.v;

  return c.json({
    mes,
    nomeMes: nomeDoMes(mes),
    mesAnterior: anteriorMes,
    atual: montarDemonstrativo(atual),
    anterior: montarDemonstrativo(anterior),
    porDia: diasDoMes(mes, hoje, [...dias.values()]),
    maisVendidos: mais!.results as unknown as MaisVendido[],
    porPagamento: pagamentos!.results as unknown as PorPagamento[],
    contasAPagar: contas!.results[0] as unknown as Financeiro["contasAPagar"],
    taxas,
  } satisfies Financeiro);
});

export default financeiro;
