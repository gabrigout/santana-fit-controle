// Números do mês que aparecem no Início, e a frase que resume o mês.
import { formatarReal } from "./dinheiro";
import { nomeDoMes } from "./datas";

export interface NumerosDoMes {
  vendidoCentavos: number;
  pedidos: number;
  pecas: number;
  ticketCentavos: number;
  recebidoCentavos: number;
  aReceberCentavos: number;
  pedidosSemPagamento: number;
  despesasCentavos: number;
  lancamentosDespesa: number;
  resultadoCentavos: number;
  /** Vendas − custo das peças − taxas da maquininha − motoboy (F3). */
  lucroBrutoCentavos: number;
  margemBruta: number | null;
  /** Peças vendidas sem custo informado: o lucro bruto aparece maior do que é. */
  pecasSemCusto: number;
}

export interface EntregasPendentes {
  total: number;
  separar: number;
  caminho: number;
}

export interface Resumo {
  mes: string;
  nomeMes: string;
  mesAnterior: string;
  atual: NumerosDoMes;
  anterior: NumerosDoMes;
  entregas: EntregasPendentes;
  frase: string;
}

const plural = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`;

/**
 * "Em dezembro de 2026: R$ 1.240,00 vendidos em 18 pedidos, R$ 380,00 de despesas e
 * resultado de R$ 690,00. 3 pedidos esperam entrega."
 */
export function fraseDoMes(mes: string, n: NumerosDoMes, entregas: EntregasPendentes): string {
  const nome = nomeDoMes(mes);
  const semLancamentos = n.pedidos === 0 && n.lancamentosDespesa === 0;
  let frase = semLancamentos
    ? `Nenhum lançamento em ${nome}. Comece lançando a primeira venda logo abaixo.`
    : `Em ${nome}: ${formatarReal(n.vendidoCentavos)} vendidos em ${plural(n.pedidos, "pedido", "pedidos")}, ` +
      `${formatarReal(n.despesasCentavos)} de despesas e resultado de ${formatarReal(n.resultadoCentavos)}.`;
  if (entregas.total > 0) {
    frase += entregas.total === 1 ? " 1 pedido espera entrega." : ` ${entregas.total} pedidos esperam entrega.`;
  }
  return frase;
}
