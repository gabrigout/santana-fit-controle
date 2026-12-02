import { Boxes, House, LayoutGrid, Package, Plus } from "lucide-preact";
import { link } from "../navegacao";

const ITENS = [
  { caminho: "/", titulo: "Início", Icone: House },
  { caminho: "/pedidos", titulo: "Pedidos", Icone: Package },
  { caminho: "/venda", titulo: "Vender", Icone: Plus, vender: true },
  { caminho: "/estoque", titulo: "Estoque", Icone: Boxes },
  { caminho: "/menu", titulo: "Mais", Icone: LayoutGrid },
];

export function BarraInferior({ caminho }: { caminho: string }) {
  return (
    <nav class="barra-inferior" aria-label="Navegação principal">
      {ITENS.map(({ caminho: c, titulo, Icone, vender }) => (
        <a key={c} href={link(c)} class={vender ? "vender" : undefined} aria-current={caminho === c ? "page" : undefined}>
          {vender ? (
            <span class="bolha"><Icone size={24} aria-hidden /></span>
          ) : (
            <Icone size={22} aria-hidden />
          )}
          <span>{titulo}</span>
        </a>
      ))}
    </nav>
  );
}
