// Eixo dos gráficos: passos redondos, rótulos em reais e dias com rótulo sem encostar.
import { describe, expect, it } from "vitest";
import { diasComRotulo, nomeDoDia, passoRedondo, rotuloReais, topoDoEixo } from "../src/compartilhado/eixo";

describe("eixo", () => {
  it("passos redondos", () => {
    expect(passoRedondo(100_000, 4)).toBe(25_000); // R$ 1.000 em 4 partes → R$ 250
    expect(passoRedondo(73_000, 4)).toBe(20_000);
    expect(passoRedondo(0)).toBe(1);
    expect(topoDoEixo(56_000, 25_000)).toBe(75_000);
    expect(topoDoEixo(0, 25_000)).toBe(0);
  });

  it("rótulos curtos em reais", () => {
    expect(rotuloReais(0)).toBe("R$ 0");
    expect(rotuloReais(25_000)).toBe("R$ 250");
    expect(rotuloReais(150_000)).toBe("R$ 1.500");
    expect(rotuloReais(1_200_000)).toBe("R$ 12 mil");
    expect(rotuloReais(1_250_000)).toBe("R$ 12,5 mil");
  });

  it("dias com rótulo: o primeiro e o último sempre, sem encostar", () => {
    expect([...diasComRotulo(12, 60)]).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]);
    const celular = [...diasComRotulo(12, 13)].sort((a, b) => a - b);
    expect(celular).toEqual([0, 2, 4, 6, 8, 11]);
    const mes = [...diasComRotulo(31, 10)].sort((a, b) => a - b);
    expect(mes[0]).toBe(0);
    expect(mes.at(-1)).toBe(30);
    for (let i = 1; i < mes.length; i++) expect((mes[i]! - mes[i - 1]!) * 10).toBeGreaterThanOrEqual(26);
  });

  it("nome do dia", () => {
    expect(nomeDoDia("2026-12-12")).toBe("Sáb, 12 dez");
  });
});
