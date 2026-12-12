// Tipos de pedidos, clientes e entregas que o Worker devolve e o app mostra.
import type { MetodoPagamento, StatusLogistica, StatusPagamento } from "./venda";

export interface PedidoResumo {
  id: number;
  order_nsu: string;
  origem: "site" | "loja" | "whatsapp" | "instagram";
  data_venda: string;
  status_pagamento: StatusPagamento;
  status_logistica: StatusLogistica;
  entrega_tipo: "entrega" | "retirada";
  regiao: string | null;
  bairro: string | null;
  total_centavos: number;
  frete_centavos: number;
  cliente_id: number | null;
  cliente_nome: string | null;
  cliente_whatsapp: string | null;
  metodo: MetodoPagamento | null;
  itens: string; // "2× Conjunto Aliny, 1× Top Cynthia"
  pecas: number;
  criado_em: string;
}

export interface ItemPedido {
  id: number;
  produto_id: string | null;
  nome_snapshot: string;
  variacao_snapshot: string | null;
  qtd: number;
  unit_centavos: number;
  ajuste_motivo: string | null;
}

export interface PedidoDetalhe extends PedidoResumo {
  preco_tipo: "varejo" | "atacado";
  subtotal_centavos: number;
  desconto_centavos: number;
  acrescimo_centavos: number;
  taxa_pagamento_centavos: number;
  endereco: string | null;
  numero: string | null;
  complemento: string | null;
  referencia: string | null;
  cep: string | null;
  observacoes: string | null;
  criado_por: string;
  pago_em: string | null;
  entregue_em: string | null;
  cancelado_em: string | null;
  itens_lista: ItemPedido[];
  entrega: { motoboy: string | null; custo_motoboy_centavos: number | null; saiu_em: string | null; entregue_em: string | null } | null;
  historico: { acao: string; usuario_email: string; em: string; depois: string | null }[];
  /** O último pagamento: "infinitepay" quando a cliente pagou no site. */
  pagamento: { canal: "loja" | "infinitepay"; parcelas: number; transaction_nsu: string | null; comprovante_url: string | null } | null;
}

export interface Cliente {
  id: number;
  nome: string;
  whatsapp: string | null;
  bairro_id: number | null;
  bairro: string | null;
  regiao: string | null;
  endereco: string | null;
  numero: string | null;
  complemento: string | null;
  referencia: string | null;
  aniversario: string | null;
  observacoes: string | null;
  pedidos: number;
  total_centavos: number;
  ultima_compra: string | null;
  atacado: number; // pedidos no atacado
}

export interface Bairro {
  id: number;
  nome: string;
  regiao: string;
  frete_centavos: number | null;
  km: number;
}

export interface DadosVenda {
  produtos: {
    id: string;
    nome: string;
    categoria: string;
    preco_centavos: number;
    atacado_centavos: number | null;
    custo_centavos: number | null;
    foto: string | null;
    variacoes: { id: number; tamanho: string; cor: string; estoque: number | null }[];
  }[];
  bairros: Bairro[];
  regras: { atacadoMinimo: number; acrescimoCartao: { credito: number; debito: number } };
  /** Promoções no ar hoje (F5c). */
  promocoes: import("./promocoes").Promocao[];
  hoje: string;
}

export interface Lancamento {
  tipo: "venda" | "despesa";
  id: number;
  data: string;
  descricao: string;
  valor_centavos: number;
  situacao: string; // "pago", "aguardando", "cancelado"...
  cancelado: boolean;
}
