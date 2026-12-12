// Pedidos: os em andamento (de qualquer mês), todos do mês, ou os do site que a cliente
// começou e não pagou (não concluídos), com filtro por origem.
import { useEffect, useMemo, useRef, useState } from "preact/hooks";
import { Globe, Package, Plus } from "lucide-preact";
import { useDados } from "../usarDados";
import { link } from "../navegacao";
import { Cabecalho, Carregando, ErroComBotao } from "../componentes/Comuns";
import { CartaoNaoConcluido, CartaoPedido } from "../componentes/CartaoPedido";
import { EstadoVazio } from "../componentes/EstadoVazio";
import { NOME_ORIGEM } from "../../compartilhado/venda";
import type { PedidoResumo } from "../../compartilhado/pedidos";

type Aba = "andamento" | "mes" | "nao_concluidos";
const SITUACAO: Record<Aba, string> = { andamento: "andamento", mes: "todos", nao_concluidos: "nao_concluidos" };

export function Pedidos({ aba: abaInicial = "andamento" }: { aba?: Aba }) {
  const [aba, setAba] = useState<Aba>(abaInicial);
  const [origem, setOrigem] = useState("");
  const { dados, erro, recarregar } = useDados<PedidoResumo[]>(`/api/pedidos?situacao=${SITUACAO[aba]}`);
  const naoConcluidos = useDados<PedidoResumo[]>("/api/pedidos?situacao=nao_concluidos");
  const visiveis = useMemo(() => (dados ?? []).filter((p) => aba === "nao_concluidos" || !origem || p.origem === origem), [dados, origem, aba]);
  const qtdNaoConcluidos = naoConcluidos.dados?.length ?? 0;
  // No celular as abas rolam para o lado: mostra a aba escolhida (ex.: vindo do aviso do Início).
  const abas = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const ativa = abas.current?.querySelector<HTMLElement>("[aria-pressed=true]");
    if (ativa && abas.current) abas.current.scrollLeft = ativa.offsetLeft - 16;
  }, [aba]);
  const atualizar = () => {
    recarregar();
    naoConcluidos.recarregar();
  };

  return (
    <>
      <Cabecalho titulo="Pedidos">
        <a class="botao" href={link("/venda")}><Plus size={18} aria-hidden /> Lançar venda</a>
      </Cabecalho>
      <div class="barra-filtros">
        <div class="atalhos" role="group" aria-label="Quais pedidos" ref={abas}>
          <button type="button" class={aba === "andamento" ? "principal" : undefined} aria-pressed={aba === "andamento"} onClick={() => setAba("andamento")}>Em andamento</button>
          <button type="button" class={aba === "mes" ? "principal" : undefined} aria-pressed={aba === "mes"} onClick={() => setAba("mes")}>Todos do mês</button>
          <button type="button" class={aba === "nao_concluidos" ? "principal" : undefined} aria-pressed={aba === "nao_concluidos"} onClick={() => setAba("nao_concluidos")}>
            Não concluídos{qtdNaoConcluidos > 0 && <span class="contador numero" aria-label={`(${qtdNaoConcluidos})`}>{qtdNaoConcluidos}</span>}
          </button>
        </div>
        {aba !== "nao_concluidos" && (
        <div class="atalhos" role="group" aria-label="Filtrar por origem">
          {["", "loja", "whatsapp", "instagram", "site"].map((o) => (
            <button key={o} type="button" class={origem === o ? "principal" : undefined} aria-pressed={origem === o} onClick={() => setOrigem(o)}>
              {o ? NOME_ORIGEM[o as keyof typeof NOME_ORIGEM] : "Todas as origens"}
            </button>
          ))}
        </div>
        )}
      </div>
      {aba === "nao_concluidos" && (
        <p class="linha-apoio">Pedidos que a cliente começou no site e não pagou. Não contam como venda e não tiram peça do estoque. Chame a cliente no WhatsApp ou marque que ela desistiu.</p>
      )}
      {erro && <ErroComBotao erro={erro} aoTentar={recarregar} />}
      {!dados && !erro && <Carregando />}
      {dados && visiveis.length === 0 && (
        <div class="cartao">
          <EstadoVazio icone={aba === "nao_concluidos" ? Globe : Package}>
            {aba === "andamento"
              ? "Nenhum pedido em andamento. Os pedidos lançados aparecem aqui até serem entregues e pagos."
              : aba === "mes"
                ? "Nenhum pedido neste mês ainda."
                : "Nenhum pedido parado no site. Quando uma cliente começa a compra e não paga, ela aparece aqui."}
          </EstadoVazio>
        </div>
      )}
      <div class="lista-cartoes">
        {visiveis.map((p) =>
          aba === "nao_concluidos" ? <CartaoNaoConcluido key={p.id} pedido={p} aoMudar={atualizar} /> : <CartaoPedido key={p.id} pedido={p} aoMudar={atualizar} />,
        )}
      </div>
    </>
  );
}
