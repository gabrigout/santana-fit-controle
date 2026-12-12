// Tipos e regras de produtos e estoque usados pelo Worker e pelo app.

export type SituacaoEstoque = "sem_contagem" | "esgotado" | "acabando" | "ok";

export interface Variacao {
  id: number;
  produto_id: string;
  tamanho: string; // '' = sem tamanho (perfumaria)
  cor: string;
  estoque: number | null; // null = ainda não contado; pode ficar negativo
  estoque_minimo: number;
  ativo: number;
  ordem: number;
}

export interface ProdutoResumo {
  id: string;
  nome: string;
  categoria: string;
  preco_centavos: number;
  atacado_centavos: number | null;
  custo_centavos: number | null;
  destaque: number;
  ativo: number;
  ordem: number;
  foto: string | null;
  variacoes: Pick<Variacao, "id" | "tamanho" | "cor" | "estoque" | "estoque_minimo">[];
}

export interface Movimento {
  id: number;
  variacao_id: number;
  tamanho: string;
  cor: string;
  tipo: string;
  qtd: number;
  motivo: string | null;
  fornecedor: string | null;
  criado_por: string;
  criado_em: string;
}

export interface ProdutoDetalhe extends Omit<ProdutoResumo, "variacoes" | "foto"> {
  tecido: string | null;
  descricao: string | null;
  nota: string | null;
  variacoes: Variacao[];
  fotos: { id: number; caminho: string; ordem: number }[];
  movimentos: Movimento[];
}

export interface Categoria {
  id: number;
  nome: string;
  ordem: number;
  ativa: number;
  produtos: number;
}

/** Resposta de toda mudança: o id da auditoria permite desfazer. */
export interface Mudanca {
  ok: true;
  auditoria_id: number;
  mensagem: string;
}

export function situacaoVariacao(v: { estoque: number | null; estoque_minimo: number }): SituacaoEstoque {
  if (v.estoque === null) return "sem_contagem";
  if (v.estoque <= 0) return "esgotado";
  if (v.estoque <= v.estoque_minimo) return "acabando";
  return "ok";
}

/** Situação do produto: esgotado se tudo zerou; acabando se algum tamanho está no mínimo. */
export function situacaoProduto(variacoes: { estoque: number | null; estoque_minimo: number }[]): SituacaoEstoque {
  if (variacoes.length === 0 || variacoes.some((v) => v.estoque === null)) {
    const contadas = variacoes.filter((v) => v.estoque !== null);
    return contadas.some((v) => situacaoVariacao(v) === "acabando" || situacaoVariacao(v) === "esgotado")
      ? "acabando"
      : "sem_contagem";
  }
  if (variacoes.every((v) => (v.estoque ?? 0) <= 0)) return "esgotado";
  if (variacoes.some((v) => situacaoVariacao(v) !== "ok")) return "acabando";
  return "ok";
}

/** Total de peças (saldo negativo conta como zero). null se algum tamanho não foi contado. */
export function totalEstoque(variacoes: { estoque: number | null }[]): number | null {
  if (variacoes.some((v) => v.estoque === null)) return null;
  return variacoes.reduce((s, v) => s + Math.max(0, v.estoque ?? 0), 0);
}

/** Nome da variação como a dona fala: "M", "M · Preto", "Único", "sem tamanho". */
export function nomeVariacao(v: { tamanho: string; cor: string }): string {
  const tamanho = v.tamanho === "" ? "sem tamanho" : v.tamanho;
  return v.cor ? `${tamanho} · ${v.cor}` : tamanho;
}

/** "44,99", "R$ 1.234,5", "44" → centavos. null se não for um valor válido. */
export function paraCentavos(texto: string): number | null {
  const limpo = texto.replace(/R\$|\s/g, "").replace(/\./g, "").replace(",", ".");
  if (!/^\d+(\.\d{1,2})?$/.test(limpo)) return null;
  return Math.round(Number(limpo) * 100);
}

/** Centavos → "44,99" para o campo de edição. */
export function centavosParaTexto(centavos: number | null): string {
  if (centavos === null) return "";
  return (centavos / 100).toFixed(2).replace(".", ",");
}

/** "Conjunto Márcia bicolor" → "conjunto-marcia-bicolor" (o id que o site usa). */
export function gerarId(nome: string): string {
  return nome
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
}
