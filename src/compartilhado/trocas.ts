// Trocas, devoluções e crédito (F6b). Tipos e regra de valor, iguais no app e no Worker.

export type TipoTroca = "troca" | "devolucao" | "credito";

export const NOME_TROCA: Record<TipoTroca, string> = {
  troca: "Troca",
  devolucao: "Devolução",
  credito: "Crédito na loja",
};

export interface ItemTroca {
  variacao_id: number;
  nome: string;
  variacao: string;
  qtd: number;
  /** Valor de uma peça, em centavos: o que a cliente pagou (volta) ou o preço de tabela (sai). */
  unit_centavos: number;
  /** Só nas peças que voltam: false quando a peça veio com defeito e não vai para a prateleira. */
  repor?: boolean;
}

export interface Troca {
  id: number;
  pedido_id: number;
  order_nsu?: string;
  tipo: TipoTroca;
  motivo: string;
  /** devolucao e credito: quanto foi devolvido ou virou crédito. troca: diferença (positivo = a cliente paga, negativo = sobra para ela). */
  valor_centavos: number;
  volta: ItemTroca[];
  sai: ItemTroca[];
  criado_por: string;
  criado_em: string;
}

const soma = (itens: { qtd: number; unit_centavos: number }[]) => itens.reduce((s, i) => s + i.qtd * i.unit_centavos, 0);

/** Valor da troca a partir das peças que voltam e das que saem. */
export function valorDaTroca(tipo: TipoTroca, volta: ItemTroca[], sai: ItemTroca[]): number {
  const devolvido = soma(volta);
  return tipo === "troca" ? soma(sai) - devolvido : devolvido;
}

export function frasePorValor(tipo: TipoTroca, valor: number, formatar: (c: number) => string): string {
  if (tipo === "devolucao") return `Devolver ${formatar(valor)} à cliente`;
  if (tipo === "credito") return `${formatar(valor)} de crédito na loja`;
  if (valor > 0) return `A cliente paga ${formatar(valor)} de diferença`;
  if (valor < 0) return `Sobram ${formatar(-valor)} para a cliente`;
  return "Troca sem diferença";
}
