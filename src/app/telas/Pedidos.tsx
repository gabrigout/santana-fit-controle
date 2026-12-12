// Pedidos: os em andamento (de qualquer mês) ou todos do mês, com filtro por origem.
import { useMemo, useState } from "preact/hooks";
import { Package, Plus } from "lucide-preact";
import { useDados } from "../usarDados";
import { link } from "../navegacao";
import { Cabecalho, Carregando, ErroComBotao } from "../componentes/Comuns";
import { CartaoPedido } from "../componentes/CartaoPedido";
import { EstadoVazio } from "../componentes/EstadoVazio";
import { NOME_ORIGEM } from "../../compartilhado/venda";
import type { PedidoResumo } from "../../compartilhado/pedidos";

export function Pedidos() {
  const [aba, setAba] = useState<"andamento" | "mes">("andamento");
  const [origem, setOrigem] = useState("");
  const { dados, erro, recarregar } = useDados<PedidoResumo[]>(`/api/pedidos?situacao=${aba === "andamento" ? "andamento" : "todos"}`);
  const visiveis = useMemo(() => (dados ?? []).filter((p) => !origem || p.origem === origem), [dados, origem]);

  return (
    <>
      <Cabecalho titulo="Pedidos">
        <a class="botao" href={link("/venda")}><Plus size={18} aria-hidden /> Lançar venda</a>
      </Cabecalho>
      <div class="barra-filtros">
        <div class="atalhos" role="group" aria-label="Quais pedidos">
          <button type="button" class={aba === "andamento" ? "principal" : undefined} aria-pressed={aba === "andamento"} onClick={() => setAba("andamento")}>Em andamento</button>
          <button type="button" class={aba === "mes" ? "principal" : undefined} aria-pressed={aba === "mes"} onClick={() => setAba("mes")}>Todos do mês</button>
        </div>
        <div class="atalhos" role="group" aria-label="Filtrar por origem">
          {["", "loja", "whatsapp", "instagram", "site"].map((o) => (
            <button key={o} type="button" class={origem === o ? "principal" : undefined} aria-pressed={origem === o} onClick={() => setOrigem(o)}>
              {o ? NOME_ORIGEM[o as keyof typeof NOME_ORIGEM] : "Todas as origens"}
            </button>
          ))}
        </div>
      </div>
      {erro && <ErroComBotao erro={erro} aoTentar={recarregar} />}
      {!dados && !erro && <Carregando />}
      {dados && visiveis.length === 0 && (
        <div class="cartao">
          <EstadoVazio icone={Package}>
            {aba === "andamento" ? "Nenhum pedido em andamento. Os pedidos lançados aparecem aqui até serem entregues e pagos." : "Nenhum pedido neste mês ainda."}
          </EstadoVazio>
        </div>
      )}
      <div class="lista-cartoes">
        {visiveis.map((p) => <CartaoPedido key={p.id} pedido={p} aoMudar={recarregar} />)}
      </div>
    </>
  );
}
