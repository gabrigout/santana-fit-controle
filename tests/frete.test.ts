import { describe, expect, it } from "vitest";
import { criarBancoLocal, freteDoSite } from "./ajuda/d1-local.mjs";
import { calcularFreteCentavos, carregarFrete, recalcularBairros, type RegraFrete } from "../src/worker/frete";

const site = freteDoSite();
const REGRA: RegraFrete = {
  gratis_ate_m: 500,
  ate_1km_centavos: 300,
  faixas: [{ ate_km: 10, por_km_centavos: 130 }, { ate_km: 20, por_km_centavos: 90 }, { ate_km: null, por_km_centavos: 80 }],
  a_combinar: ["Mosqueiro"],
};

describe("regra do frete", () => {
  it("segue a tabela aprovada (km começado conta inteiro)", () => {
    expect(calcularFreteCentavos(0.4, REGRA)).toBe(0);
    expect(calcularFreteCentavos(0.8, REGRA)).toBe(300);
    expect(calcularFreteCentavos(1.4, REGRA)).toBe(430);
    expect(calcularFreteCentavos(3.1, REGRA)).toBe(690);
    expect(calcularFreteCentavos(10.2, REGRA)).toBe(300 + 9 * 130 + 90);
    expect(calcularFreteCentavos(29.3, REGRA)).toBe(3170);
  });

  it("recalcular os 89 bairros pela regra dá os mesmos valores aprovados", async () => {
    const db = criarBancoLocal();
    const { results } = await db.prepare("SELECT id, regiao, km, frete_centavos FROM bairros").all<{ id: number; regiao: string; km: number; frete_centavos: number | null }>();
    expect(results).toHaveLength(89);
    const novos = recalcularBairros(results, REGRA);
    expect(novos.map((b) => b.frete_centavos)).toEqual(results.map((b) => b.frete_centavos));
  });
});

describe("frete entregue ao site", () => {
  it("tem a mesma origem, regra, regiões e valores do frete.json do site", async () => {
    const frete = await carregarFrete(criarBancoLocal());
    expect(frete.origem).toBe(site.origem);
    expect(frete.regra).toBe(site.regra);
    expect(frete.regioes.map((r) => r.nome)).toEqual(site.regioes.map((r) => r.nome));
    for (const r of site.regioes) {
      const nosso = frete.regioes.find((x) => x.nome === r.nome)!;
      const ordenar = (l: { nome: string }[]) => [...l].sort((a, b) => (a.nome < b.nome ? -1 : 1));
      expect(ordenar(nosso.bairros)).toEqual(ordenar(r.bairros));
    }
  });

  it("bairros em ordem alfabética do português (Águas Lindas no começo)", async () => {
    const belem = (await carregarFrete(criarBancoLocal())).regioes[0]!;
    expect(belem.bairros[0]!.nome).toBe("Águas Lindas");
    expect(belem.bairros.findIndex((b) => b.nome === "São Brás")).toBeLessThan(belem.bairros.findIndex((b) => b.nome === "Souza"));
  });
});
