import { describe, expect, it } from "vitest";
import { dataHoraBelem, diaEMes, hojeBelem, mesAnterior, mesAtualBelem, mesValido, nomeDoMes } from "../src/compartilhado/datas";

describe("datas no fuso de Belém (UTC−3)", () => {
  it("às 23h de Belém ainda é o mesmo dia, mesmo já sendo o dia seguinte em UTC", () => {
    // 2026-12-03 02:00 UTC = 2026-12-02 23:00 em Belém
    expect(hojeBelem(new Date("2026-12-03T02:00:00Z"))).toBe("2026-12-02");
  });

  it("a virada do mês acontece à meia-noite de Belém", () => {
    expect(mesAtualBelem(new Date("2027-01-01T02:59:59Z"))).toBe("2026-12");
    expect(mesAtualBelem(new Date("2027-01-01T03:00:00Z"))).toBe("2027-01");
  });

  it("mês anterior atravessa o ano", () => {
    expect(mesAnterior("2026-12")).toBe("2026-11");
    expect(mesAnterior("2027-01")).toBe("2026-12");
  });

  it("valida o formato do mês", () => {
    expect(mesValido("2026-12")).toBe(true);
    expect(mesValido("2026-13")).toBe(false);
    expect(mesValido("2026-1")).toBe(false);
    expect(mesValido("dezembro")).toBe(false);
  });

  it("escreve o mês e a data como a dona fala", () => {
    expect(nomeDoMes("2026-12")).toBe("dezembro de 2026");
    expect(nomeDoMes("2027-03")).toBe("março de 2027");
    expect(diaEMes("2026-12-02")).toBe("02/12");
    expect(dataHoraBelem("2026-12-03T02:30:00.000Z")).toBe("02/12 23:30");
  });
});
