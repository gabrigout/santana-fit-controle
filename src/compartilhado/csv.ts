// CSV para abrir direto no Excel/Planilhas em português: separador ";", vírgula nos decimais,
// BOM UTF-8 (acentos certos) e proteção contra células que o Excel leria como fórmula.

const PERIGOSO = /^[=+\-@\t\r]/;

export function celulaCsv(valor: string | number | null | undefined): string {
  if (valor === null || valor === undefined) return "";
  let t = String(valor);
  if (typeof valor === "string" && PERIGOSO.test(t)) t = `'${t}`;
  return /[";\n\r]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t;
}

/** Centavos → "12,34" (para planilha, sem "R$"). */
export const reaisCsv = (centavos: number | null | undefined) => (centavos === null || centavos === undefined ? "" : (centavos / 100).toFixed(2).replace(".", ","));

export function montarCsv(cabecalho: string[], linhas: (string | number | null | undefined)[][]): string {
  return "﻿" + [cabecalho, ...linhas].map((l) => l.map(celulaCsv).join(";")).join("\r\n") + "\r\n";
}
