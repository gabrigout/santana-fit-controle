// Promoções da loja (F5c): quando valem e quanto descontam. Mesma conta no painel e (depois) no site.
// Datas de início e fim são dias de Belém (AAAA-MM-DD), os dois inclusos.

export type TipoPromocao = "percentual" | "valor" | "frete_gratis";
export type AlvoPromocao = "tudo" | "produto" | "categoria" | "bairro" | "regiao";

export interface Promocao {
  id: number;
  nome: string;
  tipo: TipoPromocao;
  alvo_tipo: AlvoPromocao;
  alvo: string | null;
  /** "valor": centavos. "percentual": centésimos de ponto percentual (1000 = 10%). */
  valor: number;
  inicio: string;
  fim: string;
  ativa: number;
}

export const NOME_TIPO: Record<TipoPromocao, string> = { percentual: "Porcentagem", valor: "Valor em reais", frete_gratis: "Frete grátis" };
export const NOME_ALVO: Record<AlvoPromocao, string> = { tudo: "Toda a loja", produto: "Um produto", categoria: "Uma categoria", bairro: "Um bairro", regiao: "Uma região" };

export type SituacaoPromocao = "no_ar" | "agendada" | "encerrada" | "pausada";

export function situacaoPromocao(p: Pick<Promocao, "ativa" | "inicio" | "fim">, hoje: string): SituacaoPromocao {
  if (!p.ativa) return "pausada";
  if (hoje < p.inicio) return "agendada";
  if (hoje > p.fim) return "encerrada";
  return "no_ar";
}

export const estaNoAr = (p: Pick<Promocao, "ativa" | "inicio" | "fim">, hoje: string) => situacaoPromocao(p, hoje) === "no_ar";

export interface ItemDaPromocao {
  produto_id: string;
  categoria: string;
  subtotal_centavos: number;
}

export interface ResultadoPromocoes {
  desconto_centavos: number;
  frete_gratis: boolean;
  /** A promoção de desconto que valeu (só a que mais desconta). */
  desconto_de: Promocao | null;
  frete_de: Promocao | null;
}

const norm = (t: string | null) => (t ?? "").trim().toLowerCase();

/**
 * Regras:
 *  - vale só a promoção de desconto (porcentagem ou valor) que mais desconta; frete grátis vale junto;
 *  - desconto "por produto" ou "por categoria" incide só nos itens daquele alvo; "valor" nunca passa do que os itens custam;
 *  - "por bairro" e "por região" valem para a venda toda quando a entrega é ali;
 *  - frete grátis por produto/categoria vale se tiver um item do alvo na sacola.
 */
export function aplicarPromocoes(
  promocoes: Promocao[],
  venda: { itens: ItemDaPromocao[]; bairro: { nome: string; regiao: string } | null; hoje: string },
): ResultadoPromocoes {
  const noAr = promocoes.filter((p) => estaNoAr(p, venda.hoje));
  const casaItem = (p: Promocao, i: ItemDaPromocao) =>
    p.alvo_tipo === "tudo" ||
    (p.alvo_tipo === "produto" && i.produto_id === p.alvo) ||
    (p.alvo_tipo === "categoria" && norm(i.categoria) === norm(p.alvo));
  const casaBairro = (p: Promocao) =>
    !!venda.bairro && ((p.alvo_tipo === "bairro" && norm(venda.bairro.nome) === norm(p.alvo)) || (p.alvo_tipo === "regiao" && norm(venda.bairro.regiao) === norm(p.alvo)));
  const itensDe = (p: Promocao) => (p.alvo_tipo === "bairro" || p.alvo_tipo === "regiao" ? (casaBairro(p) ? venda.itens : []) : venda.itens.filter((i) => casaItem(p, i)));

  let melhor: { p: Promocao; centavos: number } | null = null;
  for (const p of noAr.filter((x) => x.tipo !== "frete_gratis")) {
    const base = itensDe(p).reduce((s, i) => s + i.subtotal_centavos, 0);
    const centavos = p.tipo === "percentual" ? Math.round((base * p.valor) / 10000) : Math.min(p.valor, base);
    if (centavos > 0 && (!melhor || centavos > melhor.centavos)) melhor = { p, centavos };
  }
  const frete = noAr.find((p) => p.tipo === "frete_gratis" && (p.alvo_tipo === "bairro" || p.alvo_tipo === "regiao" ? casaBairro(p) : itensDe(p).length > 0)) ?? null;
  return { desconto_centavos: melhor?.centavos ?? 0, frete_gratis: !!frete, desconto_de: melhor?.p ?? null, frete_de: frete };
}

/** "10% de desconto", "R$ 15,00 de desconto" ou "Frete grátis". */
export function resumoDaPromocao(p: Pick<Promocao, "tipo" | "valor">): string {
  if (p.tipo === "frete_gratis") return "Frete grátis";
  if (p.tipo === "percentual") return `${String(p.valor / 100).replace(".", ",")}% de desconto`;
  return `R$ ${(p.valor / 100).toFixed(2).replace(".", ",")} de desconto`;
}
