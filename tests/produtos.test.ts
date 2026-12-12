import { describe, expect, it } from "vitest";
import { centavosParaTexto, gerarId, nomeVariacao, paraCentavos, situacaoProduto, totalEstoque } from "../src/compartilhado/produtos";

describe("valores digitados", () => {
  it("entende o jeito brasileiro de escrever dinheiro", () => {
    expect(paraCentavos("44,99")).toBe(4499);
    expect(paraCentavos("R$ 1.234,50")).toBe(123450);
    expect(paraCentavos("44")).toBe(4400);
    expect(paraCentavos("44,9")).toBe(4490);
    expect(paraCentavos("")).toBeNull();
    expect(paraCentavos("abc")).toBeNull();
    expect(paraCentavos("-5")).toBeNull();
    expect(centavosParaTexto(4499)).toBe("44,99");
    expect(centavosParaTexto(null)).toBe("");
  });

  it("gera o id do site a partir do nome", () => {
    expect(gerarId("Conjunto Márcia bicolor")).toBe("conjunto-marcia-bicolor");
    expect(gerarId("  Body splash 212 VIP!! ")).toBe("body-splash-212-vip");
  });
});

describe("situação do estoque", () => {
  const v = (estoque: number | null, estoque_minimo = 2) => ({ estoque, estoque_minimo });

  it("classifica como a dona precisa ver", () => {
    expect(situacaoProduto([v(null), v(null)])).toBe("sem_contagem");
    expect(situacaoProduto([v(0), v(-1)])).toBe("esgotado");
    expect(situacaoProduto([v(10), v(2)])).toBe("acabando");
    expect(situacaoProduto([v(10), v(0)])).toBe("acabando");
    expect(situacaoProduto([v(10), v(5)])).toBe("ok");
    expect(situacaoProduto([v(null), v(1)])).toBe("acabando");
  });

  it("total só existe se tudo foi contado; negativo conta como zero", () => {
    expect(totalEstoque([v(3), v(-2)])).toBe(3);
    expect(totalEstoque([v(3), v(null)])).toBeNull();
  });

  it("nomeia a variação", () => {
    expect(nomeVariacao({ tamanho: "M", cor: "" })).toBe("M");
    expect(nomeVariacao({ tamanho: "M", cor: "Preto" })).toBe("M · Preto");
    expect(nomeVariacao({ tamanho: "", cor: "" })).toBe("sem tamanho");
  });
});
