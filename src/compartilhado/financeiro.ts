// Regras do financeiro (fase F3): taxas da maquininha, despesas e lucro do mês.
// Usado pelo Worker (cálculo) e pelo app (nomes e textos).
import type { MetodoPagamento } from "./venda";

export const METODOS: MetodoPagamento[] = ["pix", "dinheiro", "debito", "credito"];

/**
 * Taxa que a loja paga por forma de pagamento, em pontos-base (100 = 1%).
 * `null` = a dona ainda não informou. Nada aqui é inventado: começa vazio.
 */
export type TaxasPagamento = Record<MetodoPagamento, number | null>;

export const TAXAS_VAZIAS: TaxasPagamento = { pix: null, dinheiro: 0, debito: null, credito: null };

/** Lê o JSON guardado em configuracoes, aceitando chaves faltando. */
export function lerTaxas(valor: string | null | undefined): TaxasPagamento {
  let bruto: Partial<Record<string, unknown>> = {};
  try {
    bruto = valor ? (JSON.parse(valor) as Record<string, unknown>) : {};
  } catch {
    bruto = {};
  }
  const taxas = { ...TAXAS_VAZIAS };
  for (const m of METODOS) {
    const v = bruto[m];
    if (typeof v === "number" && Number.isFinite(v) && v >= 0) taxas[m] = Math.round(v);
    else if (v === null) taxas[m] = null;
  }
  return taxas;
}

/** Quanto a loja paga de taxa numa venda: o total cobrado × a taxa (taxa não informada = 0). */
export function calcularTaxa(totalCentavos: number, metodo: MetodoPagamento, taxas: TaxasPagamento): number {
  const bp = taxas[metodo] ?? 0;
  return Math.round((totalCentavos * bp) / 10_000);
}

export function taxasFaltando(taxas: TaxasPagamento): MetodoPagamento[] {
  return METODOS.filter((m) => taxas[m] === null);
}

/** 250 → "2,5%". */
export function pontosParaPercentual(bp: number): string {
  return `${(bp / 100).toLocaleString("pt-BR", { maximumFractionDigits: 2 })}%`;
}

// ---------- Despesas ----------

export type CategoriaDespesa = "mercadoria" | "frete_motoboy" | "embalagem" | "anuncios" | "taxas" | "aluguel_contas" | "outros";

export const CATEGORIAS_DESPESA: CategoriaDespesa[] = ["mercadoria", "embalagem", "anuncios", "frete_motoboy", "taxas", "aluguel_contas", "outros"];

export const NOME_CATEGORIA: Record<CategoriaDespesa, string> = {
  mercadoria: "Compra de mercadoria",
  frete_motoboy: "Motoboy e frete",
  embalagem: "Embalagem",
  anuncios: "Anúncios",
  taxas: "Taxas e mensalidades",
  aluguel_contas: "Aluguel e contas",
  outros: "Outros",
};

export interface Despesa {
  id: number;
  data: string;
  categoria: CategoriaDespesa;
  descricao: string;
  valor_centavos: number;
  fornecedor: string | null;
  vencimento: string | null;
  pago: 0 | 1;
  pago_em: string | null;
  criado_por: string;
  criado_em: string;
  cancelado_em: string | null;
}

/** Situação de uma conta: paga, vence depois, vence hoje ou atrasada. */
export function situacaoConta(d: Pick<Despesa, "pago" | "vencimento" | "cancelado_em">, hoje: string): "paga" | "cancelada" | "atrasada" | "hoje" | "a_vencer" {
  if (d.cancelado_em) return "cancelada";
  if (d.pago) return "paga";
  if (!d.vencimento || d.vencimento > hoje) return "a_vencer";
  return d.vencimento === hoje ? "hoje" : "atrasada";
}

// ---------- Lucro do mês ----------

/** Números brutos que o banco devolve para um mês. */
export interface BaseFinanceira {
  vendasCentavos: number;
  pedidos: number;
  custoPecasCentavos: number;
  pecasSemCusto: number;
  taxasCentavos: number;
  motoboyCentavos: number;
  entregasSemCusto: number;
  despesasPorCategoria: Partial<Record<CategoriaDespesa, number>>;
  recebidoCentavos: number;
  despesasPagasCentavos: number;
}

/**
 * O mês da loja, linha a linha.
 * - Lucro bruto = vendas − custo das peças vendidas − taxas da maquininha − motoboy das entregas.
 * - Lucro do mês = lucro bruto − despesas da loja. A compra de mercadoria fica fora:
 *   ela vira estoque, e o custo entra quando a peça é vendida (senão contaria duas vezes).
 * - Caixa = o que entrou (vendas pagas) − o que saiu (despesas pagas, inclusive mercadoria).
 */
export interface Demonstrativo extends BaseFinanceira {
  lucroBrutoCentavos: number;
  margemBruta: number | null; // 0.42 = 42%
  despesasLojaCentavos: number;
  comprasMercadoriaCentavos: number;
  lucroCentavos: number;
  caixaCentavos: number;
}

export function montarDemonstrativo(b: BaseFinanceira): Demonstrativo {
  const lucroBruto = b.vendasCentavos - b.custoPecasCentavos - b.taxasCentavos - b.motoboyCentavos;
  const compras = b.despesasPorCategoria.mercadoria ?? 0;
  const todasDespesas = Object.values(b.despesasPorCategoria).reduce((s, v) => s + (v ?? 0), 0);
  const despesasLoja = todasDespesas - compras;
  return {
    ...b,
    lucroBrutoCentavos: lucroBruto,
    margemBruta: b.vendasCentavos > 0 ? lucroBruto / b.vendasCentavos : null,
    despesasLojaCentavos: despesasLoja,
    comprasMercadoriaCentavos: compras,
    lucroCentavos: lucroBruto - despesasLoja,
    caixaCentavos: b.recebidoCentavos - b.despesasPagasCentavos,
  };
}

export interface DiaFinanceiro {
  dia: string; // AAAA-MM-DD
  vendasCentavos: number;
  despesasCentavos: number;
}

export interface MaisVendido {
  produto_id: string | null;
  nome: string;
  pecas: number;
  total_centavos: number;
}

export interface PorPagamento {
  metodo: MetodoPagamento;
  pedidos: number;
  total_centavos: number;
  taxa_centavos: number;
}

export interface Financeiro {
  mes: string;
  nomeMes: string;
  mesAnterior: string;
  atual: Demonstrativo;
  anterior: Demonstrativo;
  porDia: DiaFinanceiro[];
  maisVendidos: MaisVendido[];
  porPagamento: PorPagamento[];
  contasAPagar: { quantidade: number; total_centavos: number; atrasadas: number; proxima: string | null };
  taxas: TaxasPagamento;
}

/** Todos os dias do mês, até hoje se for o mês atual. Dias sem movimento ficam com zero. */
export function diasDoMes(mes: string, hoje: string, valores: DiaFinanceiro[]): DiaFinanceiro[] {
  const [a, m] = mes.split("-").map(Number) as [number, number];
  const total = new Date(Date.UTC(a, m, 0)).getUTCDate();
  const ultimo = hoje.slice(0, 7) === mes ? Number(hoje.slice(8, 10)) : hoje.slice(0, 7) < mes ? 0 : total;
  const porDia = new Map(valores.map((v) => [v.dia, v]));
  return Array.from({ length: ultimo }, (_, i) => {
    const dia = `${mes}-${String(i + 1).padStart(2, "0")}`;
    return porDia.get(dia) ?? { dia, vendasCentavos: 0, despesasCentavos: 0 };
  });
}
