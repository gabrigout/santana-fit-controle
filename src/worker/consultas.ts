// Consultas ao banco usadas pelo Início.
import { mesAnterior, mesAtualBelem, nomeDoMes } from "../compartilhado/datas";
import { fraseDoMes, type EntregasPendentes, type NumerosDoMes, type Resumo } from "../compartilhado/resumo";
import type { MesDisponivel } from "../compartilhado/tipos";

// Pedido cancelado ou estornado não conta como venda.
const PEDIDO_VALIDO = "status_pagamento NOT IN ('cancelado', 'estornado')";

interface LinhaNumeros {
  vendido: number | null;
  pedidos: number;
  pecas: number | null;
  recebido: number | null;
  sem_pagamento: number;
  despesas: number | null;
  lancamentos_despesa: number;
}

async function numerosDoMes(db: D1Database, mes: string): Promise<NumerosDoMes> {
  const l = await db
    .prepare(
      `SELECT
         (SELECT SUM(total_centavos) FROM pedidos WHERE substr(data_venda, 1, 7) = ?1 AND ${PEDIDO_VALIDO}) AS vendido,
         (SELECT COUNT(*)            FROM pedidos WHERE substr(data_venda, 1, 7) = ?1 AND ${PEDIDO_VALIDO}) AS pedidos,
         (SELECT SUM(i.qtd) FROM pedido_itens i JOIN pedidos p ON p.id = i.pedido_id
            WHERE substr(p.data_venda, 1, 7) = ?1 AND p.${PEDIDO_VALIDO})                                 AS pecas,
         (SELECT SUM(total_centavos) FROM pedidos WHERE substr(data_venda, 1, 7) = ?1 AND status_pagamento = 'pago') AS recebido,
         (SELECT COUNT(*) FROM pedidos WHERE substr(data_venda, 1, 7) = ?1 AND status_pagamento = 'aguardando') AS sem_pagamento,
         (SELECT SUM(valor_centavos) FROM despesas WHERE substr(data, 1, 7) = ?1 AND cancelado_em IS NULL) AS despesas,
         (SELECT COUNT(*)            FROM despesas WHERE substr(data, 1, 7) = ?1 AND cancelado_em IS NULL) AS lancamentos_despesa`,
    )
    .bind(mes)
    .first<LinhaNumeros>();

  const vendido = l?.vendido ?? 0;
  const pedidos = l?.pedidos ?? 0;
  const recebido = l?.recebido ?? 0;
  const despesas = l?.despesas ?? 0;
  return {
    vendidoCentavos: vendido,
    pedidos,
    pecas: l?.pecas ?? 0,
    ticketCentavos: pedidos > 0 ? Math.round(vendido / pedidos) : 0,
    recebidoCentavos: recebido,
    aReceberCentavos: vendido - recebido,
    pedidosSemPagamento: l?.sem_pagamento ?? 0,
    despesasCentavos: despesas,
    lancamentosDespesa: l?.lancamentos_despesa ?? 0,
    resultadoCentavos: recebido - despesas,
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
