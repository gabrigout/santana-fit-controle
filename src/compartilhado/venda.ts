// Regra da venda manual (loja física, WhatsApp, Instagram), igual no app (prévia ao vivo)
// e no Worker (que recalcula tudo antes de salvar: o navegador nunca define valores).

export type MetodoPagamento = "pix" | "dinheiro" | "credito" | "debito";
export type Origem = "loja" | "whatsapp" | "instagram";
/** levou: a cliente levou na hora; retirada: vai buscar depois; entrega: motoboy. */
export type TipoEntrega = "levou" | "retirada" | "entrega";

export interface ProdutoParaVenda {
  id: string;
  nome: string;
  preco_centavos: number;
  atacado_centavos: number | null;
  custo_centavos: number | null;
}

export interface LinhaVenda {
  produto: ProdutoParaVenda;
  variacao: { id: number; tamanho: string; cor: string };
  qtd: number;
  /** Preço mudado à mão (com motivo). */
  unitManual?: number | null;
}

export interface RegrasVenda {
  atacadoMinimo: number;
  /** Centésimos de ponto percentual: 1000 = 10%. */
  acrescimoCartao: { credito: number; debito: number };
}

export interface CalculoVenda {
  itens: { produtoId: string; variacaoId: number; nome: string; variacao: string; qtd: number; unit: number; unitTabela: number; subtotal: number; ajustado: boolean }[];
  pecas: number;
  atacado: boolean;
  subtotal: number;
  desconto: number;
  acrescimoPct: number; // em centésimos de ponto percentual
  acrescimo: number;
  frete: number;
  total: number;
}

export const NOME_PAGAMENTO: Record<MetodoPagamento, string> = {
  pix: "Pix",
  dinheiro: "Dinheiro",
  credito: "Cartão de crédito",
  debito: "Cartão de débito",
};

export const NOME_ORIGEM: Record<Origem | "site", string> = {
  loja: "Loja",
  whatsapp: "WhatsApp",
  instagram: "Instagram",
  site: "Site",
};

const nomeVariacao = (v: { tamanho: string; cor: string }) =>
  [v.tamanho === "" ? "" : v.tamanho, v.cor].filter(Boolean).join(" · ");

/**
 * Calcula a venda:
 *  - com `atacadoMinimo` peças ou mais (somando produtos diferentes), todos os itens vão a preço de atacado;
 *  - preço mudado à mão vale no lugar do da tabela;
 *  - o acréscimo do cartão (crédito/débito) é sobre os itens já com desconto, sem o frete;
 *  - total = itens − desconto + acréscimo + frete.
 */
export function calcularVenda(
  linhas: LinhaVenda[],
  opcoes: { desconto: number; pagamento: MetodoPagamento; frete: number },
  regras: RegrasVenda,
): CalculoVenda {
  const pecas = linhas.reduce((s, l) => s + l.qtd, 0);
  const atacado = pecas >= regras.atacadoMinimo;
  const itens = linhas.map((l) => {
    const unitTabela = atacado && l.produto.atacado_centavos !== null ? l.produto.atacado_centavos : l.produto.preco_centavos;
    const ajustado = l.unitManual !== undefined && l.unitManual !== null && l.unitManual !== unitTabela;
    const unit = ajustado ? (l.unitManual as number) : unitTabela;
    return {
      produtoId: l.produto.id,
      variacaoId: l.variacao.id,
      nome: l.produto.nome,
      variacao: nomeVariacao(l.variacao),
      qtd: l.qtd,
      unit,
      unitTabela,
      subtotal: unit * l.qtd,
      ajustado,
    };
  });
  const subtotal = itens.reduce((s, i) => s + i.subtotal, 0);
  const desconto = Math.min(Math.max(0, opcoes.desconto), subtotal);
  const acrescimoPct =
    opcoes.pagamento === "credito" ? regras.acrescimoCartao.credito : opcoes.pagamento === "debito" ? regras.acrescimoCartao.debito : 0;
  const acrescimo = Math.round(((subtotal - desconto) * acrescimoPct) / 10000);
  const frete = Math.max(0, opcoes.frete);
  return { itens, pecas, atacado, subtotal, desconto, acrescimoPct, acrescimo, frete, total: subtotal - desconto + acrescimo + frete };
}

/** "(91) 92008-1828", "91920081828", "+55 91 9..." → "5591920081828". null se não parecer um celular. */
export function normalizarWhatsapp(texto: string): string | null {
  let d = texto.replace(/\D/g, "");
  if (d.length === 10 || d.length === 11) d = "55" + d;
  return /^55\d{10,11}$/.test(d) ? d : null;
}

/** "5591920081828" → "(91) 92008-1828". */
export function formatarWhatsapp(d: string | null): string {
  if (!d) return "";
  const local = d.startsWith("55") ? d.slice(2) : d;
  if (local.length === 11) return `(${local.slice(0, 2)}) ${local.slice(2, 7)}-${local.slice(7)}`;
  if (local.length === 10) return `(${local.slice(0, 2)}) ${local.slice(2, 6)}-${local.slice(6)}`;
  return d;
}

/** Número do pedido no mesmo formato do site: SF-AAAAMMDD-xxxxxxxx (data de Belém). */
export function numeroDoPedido(dataBelem: string, aleatorio: string): string {
  return `SF-${dataBelem.replace(/-/g, "")}-${aleatorio.slice(0, 8)}`;
}

// ---------- Situação do pedido ----------

export type StatusLogistica = "novo" | "separando" | "pronto" | "saiu_entrega" | "entregue" | "retirado" | "cancelado";
export type StatusPagamento = "aguardando" | "pago" | "estornado" | "cancelado";

export const NOME_LOGISTICA: Record<StatusLogistica, string> = {
  novo: "Separar",
  separando: "Separando",
  pronto: "Pronto",
  saiu_entrega: "A caminho",
  entregue: "Entregue",
  retirado: "Retirado",
  cancelado: "Cancelado",
};

/** Próximo passo da logística e o texto do botão, no jeito da dona. null = nada a fazer. */
export function proximoPasso(p: { status_logistica: StatusLogistica; entrega_tipo: "entrega" | "retirada" }): { para: StatusLogistica; botao: string } | null {
  const s = p.status_logistica;
  if (s === "entregue" || s === "retirado" || s === "cancelado") return null;
  if (p.entrega_tipo === "retirada") {
    if (s === "novo" || s === "separando") return { para: "pronto", botao: "Separado, pronto para retirar" };
    return { para: "retirado", botao: "Cliente retirou" };
  }
  if (s === "novo" || s === "separando") return { para: "pronto", botao: "Separado, pronto para sair" };
  if (s === "pronto") return { para: "saiu_entrega", botao: "Saiu para entrega" };
  return { para: "entregue", botao: "Marcar entregue" };
}
