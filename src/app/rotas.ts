// Telas do painel. As que ainda não existem mostram em que fase chegam.
import {
  type LucideIcon,
  Banknote, Boxes, ChartColumn, Globe, House, MapIcon, Package, ReceiptText, Settings, Shirt, ShoppingBag, Tags, Truck, Users,
} from "lucide-preact";

export interface Rota {
  caminho: string;
  titulo: string;
  icone: LucideIcon;
  grupo: "dia" | "loja" | "gestao";
  /** Fase em que a tela chega. Sem fase = já existe. */
  fase?: string;
  /** O que a tela vai fazer, para a página "em breve". */
  promessa?: string[];
}

export const ROTAS: Rota[] = [
  { caminho: "/", titulo: "Início", icone: House, grupo: "dia" },
  { caminho: "/venda", titulo: "Lançar venda", icone: ShoppingBag, grupo: "dia" },
  { caminho: "/pedidos", titulo: "Pedidos", icone: Package, grupo: "dia" },
  { caminho: "/entregas", titulo: "Entregas", icone: Truck, grupo: "dia" },
  { caminho: "/estoque", titulo: "Estoque", icone: Boxes, grupo: "loja" },
  { caminho: "/produtos", titulo: "Produtos", icone: Shirt, grupo: "loja" },
  { caminho: "/categorias", titulo: "Categorias", icone: Tags, grupo: "loja" },
  { caminho: "/clientes", titulo: "Clientes", icone: Users, grupo: "loja" },
  {
    caminho: "/despesas", titulo: "Despesas", icone: ReceiptText, grupo: "gestao", fase: "F3",
    promessa: ["Lançar despesa em poucos toques", "Contas a pagar com vencimento", "Compra de mercadoria vira entrada no estoque"],
  },
  { caminho: "/lancamentos", titulo: "Lançamentos", icone: Banknote, grupo: "gestao" },
  {
    caminho: "/mapa", titulo: "Mapa de vendas", icone: MapIcon, grupo: "gestao", fase: "F3",
    promessa: ["Bairros da Grande Belém pintados por faixa de frete", "Vendas por bairro, sem expor clientes", "Rota do dia para o motoboy"],
  },
  { caminho: "/site", titulo: "Site da loja", icone: Globe, grupo: "gestao" },
  {
    caminho: "/relatorios", titulo: "Relatórios", icone: ChartColumn, grupo: "gestao", fase: "F6",
    promessa: ["Mais vendidos e produtos parados", "Vendas por bairro e por forma de pagamento", "Exportar CSV"],
  },
  {
    caminho: "/configuracoes", titulo: "Configurações", icone: Settings, grupo: "gestao", fase: "F3",
    promessa: ["Tabela de frete, taxas e regra do atacado", "Dados da loja e modo demonstração do site"],
  },
];

export const GRUPOS: Record<Rota["grupo"], string> = {
  dia: "Dia a dia",
  loja: "Loja",
  gestao: "Gestão",
};

/** "/produtos/conjunto-aliny" → rota "/produtos". */
export function rotaDoCaminho(caminho: string): Rota | undefined {
  return ROTAS.find((r) => r.caminho === caminho) ?? ROTAS.find((r) => r.caminho !== "/" && caminho.startsWith(r.caminho + "/"));
}

/** Item do menu que fica marcado: o da rota, mesmo numa página interna. */
export function caminhoDoMenu(caminho: string): string {
  return rotaDoCaminho(caminho)?.caminho ?? caminho;
}
