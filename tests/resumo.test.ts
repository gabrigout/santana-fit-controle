import { describe, expect, it } from "vitest";
import { formatarReal, variacaoPercentual } from "../src/compartilhado/dinheiro";
import { fraseDoMes, type NumerosDoMes } from "../src/compartilhado/resumo";

const zerado: NumerosDoMes = {
  vendidoCentavos: 0, pedidos: 0, pecas: 0, ticketCentavos: 0, recebidoCentavos: 0,
  aReceberCentavos: 0, pedidosSemPagamento: 0, despesasCentavos: 0, lancamentosDespesa: 0, resultadoCentavos: 0,
  lucroBrutoCentavos: 0, margemBruta: null, pecasSemCusto: 0,
};
const semEntregas = { total: 0, separar: 0, caminho: 0 };

describe("dinheiro", () => {
  it("formata centavos em reais com vírgula", () => {
    expect(formatarReal(4499)).toBe("R$ 44,99");
    expect(formatarReal(124000)).toBe("R$ 1.240,00");
    expect(formatarReal(0)).toBe("R$ 0,00");
    expect(formatarReal(-1500)).toBe("-R$ 15,00");
  });

  it("calcula a variação em relação ao mês anterior", () => {
    expect(variacaoPercentual(150, 100)).toBe(50);
    expect(variacaoPercentual(50, 100)).toBe(-50);
    expect(variacaoPercentual(100, 0)).toBeNull();
  });
});

describe("frase do mês", () => {
  it("sem lançamentos, diz o que fazer", () => {
    expect(fraseDoMes("2026-12", zerado, semEntregas)).toBe(
      "Nenhum lançamento em dezembro de 2026. Comece lançando a primeira venda logo abaixo.",
    );
  });

  it("com vendas, resume o mês como no protótipo", () => {
    const n = { ...zerado, vendidoCentavos: 124000, pedidos: 18, despesasCentavos: 38000, lancamentosDespesa: 4, resultadoCentavos: 69000 };
    expect(fraseDoMes("2026-12", n, { total: 3, separar: 2, caminho: 1 })).toBe(
      "Em dezembro de 2026: R$ 1.240,00 vendidos em 18 pedidos, R$ 380,00 de despesas e resultado de R$ 690,00. " +
        "3 pedidos esperam entrega.",
    );
  });

  it("usa o singular quando é um só", () => {
    const n = { ...zerado, vendidoCentavos: 4499, pedidos: 1, resultadoCentavos: 4499 };
    expect(fraseDoMes("2026-12", n, { total: 1, separar: 1, caminho: 0 })).toBe(
      "Em dezembro de 2026: R$ 44,99 vendidos em 1 pedido, R$ 0,00 de despesas e resultado de R$ 44,99. " +
        "1 pedido espera entrega.",
    );
  });
});
