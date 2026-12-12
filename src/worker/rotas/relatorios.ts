// Relatórios (F6): mais vendidos, produtos parados, vendas por pagamento, origem e bairro, e CSV.
// Nunca por pessoa: só por bairro (LGPD). Nome e WhatsApp de cliente não saem nem no CSV.
import { Hono } from "hono";
import { PEDIDO_VALIDO } from "../consultas";
import { hojeBelem, mesAtualBelem, mesValido, nomeDoMes } from "../../compartilhado/datas";
import { montarCsv, reaisCsv } from "../../compartilhado/csv";
import { NOME_CATEGORIA, type CategoriaDespesa } from "../../compartilhado/financeiro";
import { NOME_ORIGEM, NOME_PAGAMENTO } from "../../compartilhado/venda";
import type { Contexto } from "../tipos";
import type { ErroApi } from "../../compartilhado/tipos";

const relatorios = new Hono<Contexto>();

/** Dias corridos entre dois dias AAAA-MM-DD. */
export function diasEntre(de: string, ate: string): number {
  return Math.round((Date.parse(`${ate}T12:00:00Z`) - Date.parse(`${de}T12:00:00Z`)) / 86_400_000);
}

const mesDaConsulta = (c: { req: { query: (k: string) => string | undefined } }) => c.req.query("mes") ?? mesAtualBelem();

relatorios.get("/relatorios", async (c) => {
  const mes = mesDaConsulta(c);
  if (!mesValido(mes)) return c.json<ErroApi>({ erro: "Mês inválido. Use o formato AAAA-MM, ex.: 2026-12." }, 400);
  const dias = Math.min(365, Math.max(7, Number(c.req.query("dias")) || 60));
  const db = c.env.DB;
  const hoje = hojeBelem();

  const [resumo, maisVendidos, pagamento, origem, bairros, produtos] = await db.batch([
    db
      .prepare(
        `SELECT COUNT(*) AS pedidos, COALESCE(SUM(total_centavos), 0) AS vendas,
                COALESCE((SELECT SUM(i.qtd) FROM pedido_itens i JOIN pedidos x ON x.id = i.pedido_id
                           WHERE substr(x.data_venda, 1, 7) = ?1 AND x.${PEDIDO_VALIDO}), 0) AS pecas
         FROM pedidos WHERE substr(data_venda, 1, 7) = ?1 AND ${PEDIDO_VALIDO}`,
      )
      .bind(mes),
    db
      .prepare(
        `SELECT COALESCE(i.produto_id, i.nome_snapshot) AS id, i.nome_snapshot AS nome, SUM(i.qtd) AS pecas, SUM(i.qtd * i.unit_centavos) AS receita
         FROM pedido_itens i JOIN pedidos p ON p.id = i.pedido_id
         WHERE substr(p.data_venda, 1, 7) = ? AND p.${PEDIDO_VALIDO}
         GROUP BY COALESCE(i.produto_id, i.nome_snapshot) ORDER BY pecas DESC, receita DESC LIMIT 10`,
      )
      .bind(mes),
    db
      .prepare(
        `SELECT g.metodo, COUNT(DISTINCT g.pedido_id) AS pedidos, SUM(g.valor_bruto_centavos) AS total
         FROM pagamentos g JOIN pedidos p ON p.id = g.pedido_id
         WHERE substr(p.data_venda, 1, 7) = ? AND p.${PEDIDO_VALIDO} AND g.status = 'pago'
         GROUP BY g.metodo ORDER BY total DESC`,
      )
      .bind(mes),
    db
      .prepare(
        `SELECT origem, COUNT(*) AS pedidos, SUM(total_centavos) AS total FROM pedidos
         WHERE substr(data_venda, 1, 7) = ? AND ${PEDIDO_VALIDO} GROUP BY origem ORDER BY total DESC`,
      )
      .bind(mes),
    db
      .prepare(
        `SELECT COALESCE(NULLIF(bairro, ''), 'Sem entrega') AS bairro, COALESCE(regiao, '') AS regiao, COUNT(*) AS pedidos, SUM(total_centavos) AS total
         FROM pedidos WHERE substr(data_venda, 1, 7) = ? AND ${PEDIDO_VALIDO}
         GROUP BY COALESCE(NULLIF(bairro, ''), 'Sem entrega'), COALESCE(regiao, '') ORDER BY pedidos DESC, total DESC LIMIT 15`,
      )
      .bind(mes),
    db.prepare(
      `SELECT p.id, p.nome, p.categoria, substr(p.criado_em, 1, 10) AS criado,
              (SELECT SUM(v.estoque) FROM variacoes v WHERE v.produto_id = p.id AND v.ativo = 1 AND v.estoque IS NOT NULL) AS estoque,
              (SELECT COUNT(*) FROM variacoes v WHERE v.produto_id = p.id AND v.ativo = 1 AND v.estoque IS NULL) AS nao_contadas,
              (SELECT MAX(x.data_venda) FROM pedido_itens i JOIN pedidos x ON x.id = i.pedido_id WHERE i.produto_id = p.id AND x.${PEDIDO_VALIDO}) AS ultima_venda
       FROM produtos p WHERE p.ativo = 1`,
    ),
  ]);

  type Prod = { id: string; nome: string; categoria: string; criado: string; estoque: number | null; nao_contadas: number; ultima_venda: string | null };
  const parados = (produtos!.results as unknown as Prod[])
    .map((p) => ({ ...p, dias: diasEntre(p.ultima_venda ?? p.criado, hoje) }))
    // Parado: tem peça (ou ainda não foi contado) e a última venda, ou o cadastro, passou do prazo.
    .filter((p) => p.dias >= dias && ((p.estoque ?? 0) > 0 || p.nao_contadas > 0))
    .sort((a, b) => b.dias - a.dias)
    .slice(0, 30)
    .map((p) => ({ id: p.id, nome: p.nome, categoria: p.categoria, estoque: p.estoque, nao_contadas: p.nao_contadas, ultima_venda: p.ultima_venda, dias: p.dias }));

  const r = resumo!.results[0] as { pedidos: number; vendas: number; pecas: number };
  return c.json({
    mes,
    nomeMes: nomeDoMes(mes),
    dias,
    resumo: { ...r, ticket_medio: r.pedidos ? Math.round(r.vendas / r.pedidos) : null },
    mais_vendidos: maisVendidos!.results,
    por_pagamento: (pagamento!.results as { metodo: keyof typeof NOME_PAGAMENTO; pedidos: number; total: number }[]).map((x) => ({ ...x, nome: NOME_PAGAMENTO[x.metodo] ?? x.metodo })),
    por_origem: (origem!.results as { origem: keyof typeof NOME_ORIGEM; pedidos: number; total: number }[]).map((x) => ({ ...x, nome: NOME_ORIGEM[x.origem] ?? x.origem })),
    por_bairro: bairros!.results,
    parados,
  });
});

function arquivo(nome: string, conteudo: string) {
  return new Response(conteudo, {
    headers: { "content-type": "text/csv; charset=utf-8", "content-disposition": `attachment; filename="${nome}"`, "cache-control": "no-store" },
  });
}

/** Pedidos do mês, uma linha por pedido. Sem nome, WhatsApp nem endereço de cliente. */
relatorios.get("/relatorios/vendas.csv", async (c) => {
  const mes = mesDaConsulta(c);
  if (!mesValido(mes)) return c.json<ErroApi>({ erro: "Mês inválido." }, 400);
  const { results } = await c.env.DB
    .prepare(
      `SELECT p.order_nsu, p.data_venda, p.origem, p.status_pagamento, p.status_logistica, p.preco_tipo, p.entrega_tipo,
              COALESCE(p.regiao, '') AS regiao, COALESCE(p.bairro, '') AS bairro,
              (SELECT GROUP_CONCAT(g.metodo) FROM pagamentos g WHERE g.pedido_id = p.id) AS pagamento,
              (SELECT SUM(i.qtd) FROM pedido_itens i WHERE i.pedido_id = p.id) AS pecas,
              p.subtotal_centavos, p.desconto_centavos, p.acrescimo_centavos, p.frete_centavos, p.total_centavos, p.taxa_pagamento_centavos
       FROM pedidos p WHERE substr(p.data_venda, 1, 7) = ? ORDER BY p.data_venda, p.id`,
    )
    .bind(mes)
    .all<Record<string, string | number | null>>();
  const linhas = results.map((r) => [
    r.order_nsu, r.data_venda, NOME_ORIGEM[r.origem as keyof typeof NOME_ORIGEM] ?? r.origem, r.status_pagamento, r.status_logistica, r.preco_tipo, r.entrega_tipo,
    r.regiao, r.bairro, r.pagamento, r.pecas, reaisCsv(r.subtotal_centavos as number), reaisCsv(r.desconto_centavos as number),
    reaisCsv(r.acrescimo_centavos as number), reaisCsv(r.frete_centavos as number), reaisCsv(r.total_centavos as number), reaisCsv(r.taxa_pagamento_centavos as number),
  ]);
  return arquivo(
    `vendas-${mes}.csv`,
    montarCsv(["Pedido", "Data", "Origem", "Pagamento (situação)", "Logística", "Preço", "Entrega", "Região", "Bairro", "Forma de pagamento", "Peças", "Itens (R$)", "Desconto (R$)", "Acréscimo (R$)", "Frete (R$)", "Total (R$)", "Taxa (R$)"], linhas),
  );
});

relatorios.get("/relatorios/despesas.csv", async (c) => {
  const mes = mesDaConsulta(c);
  if (!mesValido(mes)) return c.json<ErroApi>({ erro: "Mês inválido." }, 400);
  const { results } = await c.env.DB
    .prepare(
      `SELECT data, categoria, descricao, COALESCE(fornecedor, '') AS fornecedor, valor_centavos, pago, COALESCE(vencimento, '') AS vencimento, cancelado_em
       FROM despesas WHERE substr(data, 1, 7) = ? ORDER BY data, id`,
    )
    .bind(mes)
    .all<{ data: string; categoria: CategoriaDespesa; descricao: string; fornecedor: string; valor_centavos: number; pago: number; vencimento: string; cancelado_em: string | null }>();
  const linhas = results.map((d) => [d.data, NOME_CATEGORIA[d.categoria] ?? d.categoria, d.descricao, d.fornecedor, reaisCsv(d.valor_centavos), d.cancelado_em ? "Cancelada" : d.pago ? "Paga" : "A pagar", d.vencimento]);
  return arquivo(`despesas-${mes}.csv`, montarCsv(["Data", "Categoria", "Descrição", "Fornecedor", "Valor (R$)", "Situação", "Vencimento"], linhas));
});

export default relatorios;
