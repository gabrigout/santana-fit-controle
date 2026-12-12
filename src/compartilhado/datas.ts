// Datas no fuso de Belém (America/Belem: UTC−3 o ano todo, sem horário de verão).

const DESLOCAMENTO_MS = -3 * 60 * 60 * 1000;

const MESES = [
  "janeiro", "fevereiro", "março", "abril", "maio", "junho",
  "julho", "agosto", "setembro", "outubro", "novembro", "dezembro",
] as const;

/** Dia de hoje em Belém, "AAAA-MM-DD". */
export function hojeBelem(agora: Date = new Date()): string {
  return new Date(agora.getTime() + DESLOCAMENTO_MS).toISOString().slice(0, 10);
}

/** Mês atual em Belém, "AAAA-MM". */
export function mesAtualBelem(agora: Date = new Date()): string {
  return hojeBelem(agora).slice(0, 7);
}

/** Confere o formato "AAAA-MM" com mês de 01 a 12. */
export function mesValido(mes: string): boolean {
  return /^\d{4}-(0[1-9]|1[0-2])$/.test(mes);
}

/** "2026-12" → "2026-11"; "2026-01" → "2025-12". */
export function mesAnterior(mes: string): string {
  const [ano, m] = mes.split("-").map(Number) as [number, number];
  return m === 1 ? `${ano - 1}-12` : `${ano}-${String(m - 1).padStart(2, "0")}`;
}

/** "2026-12" → "dezembro de 2026". */
export function nomeDoMes(mes: string): string {
  const [ano, m] = mes.split("-").map(Number) as [number, number];
  return `${MESES[m - 1]} de ${ano}`;
}

/** "2026-12" → "dezembro" (sem o ano). */
export function nomeCurtoDoMes(mes: string): string {
  return MESES[Number(mes.slice(5, 7)) - 1] ?? mes;
}

/** "2026-12-02" → "02/12". */
export function diaEMes(data: string): string {
  return `${data.slice(8, 10)}/${data.slice(5, 7)}`;
}

/** Instante em UTC ("2026-12-02T18:04:00.000Z") → "02/12 15:04" no horário de Belém. */
export function dataHoraBelem(iso: string): string {
  const d = new Date(new Date(iso).getTime() + DESLOCAMENTO_MS).toISOString();
  return `${d.slice(8, 10)}/${d.slice(5, 7)} ${d.slice(11, 16)}`;
}
