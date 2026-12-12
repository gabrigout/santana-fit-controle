import { describe, expect, it } from "vitest";
import { calcularVenda, formatarWhatsapp, normalizarWhatsapp, numeroDoPedido, proximoPasso, type LinhaVenda } from "../src/compartilhado/venda";

const REGRAS = { atacadoMinimo: 3, acrescimoCartao: { credito: 1000, debito: 500 } };
const aliny = { id: "conjunto-aliny", nome: "Conjunto Aliny", preco_centavos: 4499, atacado_centavos: 3999, custo_centavos: null };
const top = { id: "top-cynthia", nome: "Top Cynthia", preco_centavos: 3899, atacado_centavos: 3499, custo_centavos: null };
const splash = { id: "body-splash", nome: "Body splash", preco_centavos: 2799, atacado_centavos: null, custo_centavos: null };
const linha = (produto: LinhaVenda["produto"], qtd: number, unitManual?: number): LinhaVenda => ({ produto, variacao: { id: 1, tamanho: "Único", cor: "" }, qtd, unitManual });

describe("cálculo da venda (regras da loja)", () => {
  it("varejo com menos de 3 peças, Pix sem acréscimo", () => {
    const v = calcularVenda([linha(aliny, 2)], { desconto: 0, pagamento: "pix", frete: 0 }, REGRAS);
    expect(v.atacado).toBe(false);
    expect(v.total).toBe(8998);
  });

  it("atacado com 3 peças misturando produtos", () => {
    const v = calcularVenda([linha(aliny, 2), linha(top, 1)], { desconto: 0, pagamento: "pix", frete: 690 }, REGRAS);
    expect(v.atacado).toBe(true);
    expect(v.itens.map((i) => i.unit)).toEqual([3999, 3499]);
    expect(v.total).toBe(3999 * 2 + 3499 + 690);
  });

  it("produto sem preço de atacado fica no varejo mesmo no atacado", () => {
    const v = calcularVenda([linha(aliny, 2), linha(splash, 1)], { desconto: 0, pagamento: "pix", frete: 0 }, REGRAS);
    expect(v.itens.map((i) => i.unit)).toEqual([3999, 2799]);
  });

  it("crédito +10% e débito +5% sobre os itens com desconto, sem o frete", () => {
    const credito = calcularVenda([linha(aliny, 1)], { desconto: 499, pagamento: "credito", frete: 690 }, REGRAS);
    expect(credito.acrescimo).toBe(400); // 10% de 40,00
    expect(credito.total).toBe(4499 - 499 + 400 + 690);
    const debito = calcularVenda([linha(aliny, 1)], { desconto: 0, pagamento: "debito", frete: 0 }, REGRAS);
    expect(debito.acrescimo).toBe(225); // 5% de 44,99 = 2,2495 → 2,25
  });

  it("preço mudado à mão vale no lugar da tabela", () => {
    const v = calcularVenda([linha(aliny, 1, 4000)], { desconto: 0, pagamento: "pix", frete: 0 }, REGRAS);
    expect(v.itens[0]).toMatchObject({ unit: 4000, unitTabela: 4499, ajustado: true });
    expect(calcularVenda([linha(aliny, 1, 4499)], { desconto: 0, pagamento: "pix", frete: 0 }, REGRAS).itens[0]!.ajustado).toBe(false);
  });

  it("desconto não passa do valor dos itens", () => {
    const v = calcularVenda([linha(aliny, 1)], { desconto: 99999, pagamento: "pix", frete: 500 }, REGRAS);
    expect(v.desconto).toBe(4499);
    expect(v.total).toBe(500);
  });
});

describe("WhatsApp e número do pedido", () => {
  it("normaliza e formata", () => {
    expect(normalizarWhatsapp("(91) 92008-1828")).toBe("5591920081828");
    expect(normalizarWhatsapp("+55 91 92008-1828")).toBe("5591920081828");
    expect(normalizarWhatsapp("1234")).toBeNull();
    expect(formatarWhatsapp("5591920081828")).toBe("(91) 92008-1828");
  });

  it("número no formato do site, com a data de Belém", () => {
    expect(numeroDoPedido("2026-12-02", "a68b552a9f")).toBe("SF-20261202-a68b552a");
  });
});

describe("próximo passo do pedido", () => {
  it("entrega: separar → pronto → saiu → entregue", () => {
    expect(proximoPasso({ status_logistica: "novo", entrega_tipo: "entrega" })?.para).toBe("pronto");
    expect(proximoPasso({ status_logistica: "pronto", entrega_tipo: "entrega" })).toEqual({ para: "saiu_entrega", botao: "Saiu para entrega" });
    expect(proximoPasso({ status_logistica: "saiu_entrega", entrega_tipo: "entrega" })?.botao).toBe("Marcar entregue");
    expect(proximoPasso({ status_logistica: "entregue", entrega_tipo: "entrega" })).toBeNull();
  });

  it("retirada: separar → pronto → cliente retirou", () => {
    expect(proximoPasso({ status_logistica: "pronto", entrega_tipo: "retirada" })).toEqual({ para: "retirado", botao: "Cliente retirou" });
  });
});
