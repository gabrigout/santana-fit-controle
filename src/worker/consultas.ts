// Consultas ao banco usadas pelo Início.
import { mesAnterior, mesAtualBelem, nomeDoMes } from "../compartilhado/datas";
import { fraseDoMes, type EntregasPendentes, type NumerosDoMes, type Resumo } from "../compartilhado/resumo";
import type { MesDisponivel } from "../compartilhado/tipos";
import { montarDemonstrativo, type BaseFinanceira, type CategoriaDespesa } from "../compartilhado/financeiro";

// Pedido cancelado ou estornado não conta como venda.
// Pedido que conta como venda. Pedido do site esperando pagamento ainda não é venda: a cliente
// pode ter desistido no checkout (ele aparece em "Não concluídos").
export const PEDIDO_VALIDO = "status_pagamento NOT IN ('cancelado', 'estornado') AND (origem <> 'site' OR status_pagamento <> 'aguardando')";
/** Pedido do site que a cliente começou e não pagou. */
export const NAO_CONCLUIDO = "origem = 'site' AND status_pagamento = 'aguardando' AND status_logistica <> 'cancelado'";

interface LinhaBase {
  vendas: number | null;
  pedidos: number;
  pecas: number | null;
  custo: number | null;
  pecas_sem_custo: number | null;
  taxas: number | null;
  motoboy: number | null;
  entregas_sem_custo: number;
  recebido: number | null;
  sem_pagamento: number;
  despesas_pagas: number | null;
}

/** Os números brutos de um mês: vendas, custos, taxas, motoboy, despesas e caixa. */
export async function baseFinanceira(db: D1Database, mes: string): Promise<BaseFinanceira & { pecas: number; pedidosSemPagamento: number; lancamentosDespesa: number }> {
  const [linha, categorias] = await db.batch([
    db
      .prepare(
        `SELECT
           (SELECT SUM(total_centavos) FROM pedidos WHERE substr(data_venda, 1, 7) = ?1 AND ${PEDIDO_VALIDO}) AS vendas,
           (SELECT COUNT(*)            FROM pedidos WHERE substr(data_venda, 1, 7) = ?1 AND ${PEDIDO_VALIDO}) AS pedidos,
           (SELECT SUM(i.qtd) FROM pedido_itens i JOIN pedidos p ON p.id = i.pedido_id
              WHERE substr(p.data_venda, 1, 7) = ?1 AND p.${PEDIDO_VALIDO})                                  AS pecas,
           (SELECT SUM(i.qtd * i.custo_unit_centavos) FROM pedido_itens i JOIN pedidos p ON p.id = i.pedido_id
              WHERE substr(p.data_venda, 1, 7) = ?1 AND p.${PEDIDO_VALIDO})                                  AS custo,
           (SELECT SUM(i.qtd) FROM pedido_itens i JOIN pedidos p ON p.id = i.pedido_id
              WHERE substr(p.data_venda, 1, 7) = ?1 AND p.${PEDIDO_VALIDO} AND i.custo_unit_centavos IS NULL) AS pecas_sem_custo,
           (SELECT SUM(taxa_pagamento_centavos) FROM pedidos WHERE substr(data_venda, 1, 7) = ?1 AND ${PEDIDO_VALIDO}) AS taxas,
           (SELECT SUM(e.custo_motoboy_centavos) FROM entregas e JOIN pedidos p ON p.id = e.pedido_id
              WHERE substr(p.data_venda, 1, 7) = ?1 AND p.${PEDIDO_VALIDO})                                  AS motoboy,
           (SELECT COUNT(*) FROM entregas e JOIN pedidos p ON p.id = e.pedido_id
              WHERE substr(p.data_venda, 1, 7) = ?1 AND p.${PEDIDO_VALIDO} AND e.custo_motoboy_centavos IS NULL) AS entregas_sem_custo,
           (SELECT SUM(total_centavos) FROM pedidos WHERE substr(data_venda, 1, 7) = ?1 AND status_pagamento = 'pago') AS recebido,
           (SELECT COUNT(*) FROM pedidos WHERE substr(data_venda, 1, 7) = ?1 AND status_pagamento = 'aguardando' AND origem <> 'site') AS sem_pagamento,
           (SELECT SUM(valor_centavos) FROM despesas WHERE pago = 1 AND substr(pago_em, 1, 7) = ?1 AND cancelado_em IS NULL) AS despesas_pagas`,
      )
      .bind(mes),
    db
      .prepare(
        `SELECT categoria, SUM(valor_centavos) AS total, COUNT(*) AS n FROM despesas
         WHERE substr(data, 1, 7) = ? AND cancelado_em IS NULL GROUP BY categoria`,
      )
      .bind(mes),
  ]);
  const l = linha!.results[0] as LinhaBase | undefined;
  const cats = categorias!.results as { categoria: CategoriaDespesa; total: number; n: number }[];
  return {
    vendasCentavos: l?.vendas ?? 0,
    pedidos: l?.pedidos ?? 0,
    pecas: l?.pecas ?? 0,
    custoPecasCentavos: l?.custo ?? 0,
    pecasSemCusto: l?.pecas_sem_custo ?? 0,
    taxasCentavos: l?.taxas ?? 0,
    motoboyCentavos: l?.motoboy ?? 0,
    entregasSemCusto: l?.entregas_sem_custo ?? 0,
    despesasPorCategoria: Object.fromEntries(cats.map((c) => [c.categoria, c.total])),
    recebidoCentavos: l?.recebido ?? 0,
    despesasPagasCentavos: l?.despesas_pagas ?? 0,
    pedidosSemPagamento: l?.sem_pagamento ?? 0,
    lancamentosDespesa: cats.reduce((s, c) => s + c.n, 0),
  };
}

async function numerosDoMes(db: D1Database, mes: string): Promise<NumerosDoMes> {
  const b = await baseFinanceira(db, mes);
  const d = montarDemonstrativo(b);
  const despesas = d.despesasLojaCentavos + d.comprasMercadoriaCentavos;
  return {
    vendidoCentavos: b.vendasCentavos,
    pedidos: b.pedidos,
    pecas: b.pecas,
    ticketCentavos: b.pedidos > 0 ? Math.round(b.vendasCentavos / b.pedidos) : 0,
    recebidoCentavos: b.recebidoCentavos,
    aReceberCentavos: b.vendasCentavos - b.recebidoCentavos,
    pedidosSemPagamento: b.pedidosSemPagamento,
    despesasCentavos: despesas,
    lancamentosDespesa: b.lancamentosDespesa,
    resultadoCentavos: b.recebidoCentavos - despesas,
    lucroBrutoCentavos: d.lucroBrutoCentavos,
    margemBruta: d.margemBruta,
    pecasSemCusto: b.pecasSemCusto,
  };
}

/** Pedidos de qualquer mês que ainda não foram entregues nem retirados. */
async function entregasPendentes(db: D1Database): Promise<EntregasPendentes> {
  const l = await db
    .prepare(
      `SELECT
         COUNT(*) AS total,
         SUM(status_logistica IN ('novo', 'separando', 'pronto')) AS separar,
         SUM(status_logistica = 'saiu_entrega') AS caminho
       FROM pedidos
       WHERE status_logistica NOT IN ('entregue', 'retirado', 'cancelado') AND ${PEDIDO_VALIDO}`,
    )
    .first<{ total: number; separar: number | null; caminho: number | null }>();
  return { total: l?.total ?? 0, separar: l?.separar ?? 0, caminho: l?.caminho ?? 0 };
}

export async function resumoDoMes(db: D1Database, mes: string): Promise<Resumo> {
  const anteriorMes = mesAnterior(mes);
  const [atual, anterior, entregas] = await Promise.all([
    numerosDoMes(db, mes),
    numerosDoMes(db, anteriorMes),
    entregasPendentes(db),
  ]);
  return {
    mes,
    nomeMes: nomeDoMes(mes),
    mesAnterior: anteriorMes,
    atual,
    anterior,
    entregas,
    frase: fraseDoMes(mes, atual, entregas),
  };
}

/** O mês atual e todo mês que tiver venda ou despesa, do mais novo para o mais antigo. */
export async function mesesDisponiveis(db: D1Database, agora = new Date()): Promise<MesDisponivel[]> {
  const { results } = await db
    .prepare(
      `SELECT substr(data_venda, 1, 7) AS mes FROM pedidos
       UNION SELECT substr(data, 1, 7) FROM despesas WHERE cancelado_em IS NULL`,
    )
    .all<{ mes: string }>();
  const meses = new Set(results.map((r) => r.mes));
  meses.add(mesAtualBelem(agora));
  return [...meses].sort().reverse().map((mes) => ({ mes, nome: nomeDoMes(mes) }));
}
