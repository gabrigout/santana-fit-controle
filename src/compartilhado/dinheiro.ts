// Dinheiro sempre em centavos (inteiro). Só vira "R$ 1.234,56" na hora de mostrar.

const formato = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });

/** 123456 → "R$ 1.234,56" (com espaço comum, para copiar e colar sem surpresa). */
export function formatarReal(centavos: number): string {
  return formato.format(centavos / 100).replace(/ /g, " ");
}

/** Variação percentual entre dois valores. null quando não dá para comparar (anterior zero). */
export function variacaoPercentual(atual: number, anterior: number): number | null {
  if (anterior === 0) return null;
  return Math.round(((atual - anterior) / Math.abs(anterior)) * 100);
}
