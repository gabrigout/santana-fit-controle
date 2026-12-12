// Contas do eixo dos gráficos: passos redondos e rótulos curtos em reais.

/** Passo "redondo" (1, 2, 2,5 ou 5 × 10ⁿ) que divide `extensao` em cerca de `partes`. */
export function passoRedondo(extensao: number, partes = 4): number {
  if (extensao <= 0) return 1;
  const bruto = extensao / partes;
  const ordem = 10 ** Math.floor(Math.log10(bruto));
  const n = bruto / ordem;
  const fator = n <= 1 ? 1 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 5 ? 5 : 10;
  return fator * ordem;
}

/** Até onde o eixo vai (múltiplo do passo, nunca menor que o valor). */
export function topoDoEixo(valor: number, passo: number): number {
  return valor <= 0 ? 0 : Math.ceil(valor / passo) * passo;
}

/** Centavos → rótulo do eixo: "R$ 0", "R$ 250", "R$ 1.500", "R$ 12 mil". */
export function rotuloReais(centavos: number): string {
  const reais = Math.round(centavos / 100);
  if (Math.abs(reais) >= 10_000) {
    const mil = reais / 1000;
    return `R$ ${mil.toLocaleString("pt-BR", { maximumFractionDigits: mil % 1 === 0 ? 0 : 1 })} mil`;
  }
  return `R$ ${reais.toLocaleString("pt-BR")}`;
}

/** Quais dias ganham rótulo embaixo, para não encostarem: sempre o 1º e o último. */
export function diasComRotulo(total: number, larguraDia: number, minimo = 26): Set<number> {
  const marcados = new Set<number>();
  if (total === 0) return marcados;
  const passos = [1, 2, 5, 7, 10, 15];
  const passo = passos.find((p) => p * larguraDia >= minimo) ?? 15;
  for (let i = 0; i < total; i += passo) marcados.add(i);
  const ultimo = total - 1;
  // O último entra; se encostar no anterior marcado, o anterior sai.
  const anterior = Math.floor(ultimo / passo) * passo;
  if (anterior !== ultimo && (ultimo - anterior) * larguraDia < minimo && anterior !== 0) marcados.delete(anterior);
  marcados.add(ultimo);
  return marcados;
}

const DIAS_SEMANA = ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"];
const MESES = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];

/** Nome curto do dia, para a dica e a tabela: "2026-12-12" → "Sáb, 12 dez". */
export function nomeDoDia(dia: string): string {
  const [a, m, d] = dia.split("-").map(Number) as [number, number, number];
  const texto = `${DIAS_SEMANA[new Date(Date.UTC(a, m - 1, d)).getUTCDay()]}, ${d} ${MESES[m - 1]}`;
  return texto.charAt(0).toUpperCase() + texto.slice(1);
}
