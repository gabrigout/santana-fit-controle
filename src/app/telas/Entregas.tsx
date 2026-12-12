// Entregas: o que sai hoje, agrupado por região e bairro (do mais perto para o mais longe).
import { MapPin, MessageCircle, Truck } from "lucide-preact";
import { useDados } from "../usarDados";
import { link } from "../navegacao";
import { Cabecalho, Carregando, ErroComBotao } from "../componentes/Comuns";
import { EstadoVazio } from "../componentes/EstadoVazio";
import { linkWhatsapp, mudarStatus } from "../componentes/CartaoPedido";
import { linkMapa } from "./Pedido";
import { formatarReal } from "../../compartilhado/dinheiro";
import { NOME_LOGISTICA, proximoPasso, type StatusLogistica } from "../../compartilhado/venda";

interface Entrega {
  id: number;
  order_nsu: string;
  status_logistica: StatusLogistica;
  status_pagamento: string;
  regiao: string | null;
  bairro: string | null;
  endereco: string | null;
  numero: string | null;
  complemento: string | null;
  referencia: string | null;
  frete_centavos: number;
  total_centavos: number;
  cliente_nome: string | null;
  cliente_whatsapp: string | null;
  custo_motoboy_centavos: number | null;
  km: number | null;
}

export function Entregas() {
  const { dados, erro, recarregar } = useDados<Entrega[]>("/api/entregas");
  const pendentes = (dados ?? []).filter((e) => e.status_logistica !== "entregue");
  const feitas = (dados ?? []).filter((e) => e.status_logistica === "entregue");
  const grupos = new Map<string, Entrega[]>();
  for (const e of pendentes) {
    const chave = `${e.regiao ?? "Sem região"} · ${e.bairro ?? "sem bairro"}`;
    grupos.set(chave, [...(grupos.get(chave) ?? []), e]);
  }
  const cobrado = (dados ?? []).reduce((s, e) => s + e.frete_centavos, 0);
  const pago = (dados ?? []).reduce((s, e) => s + (e.custo_motoboy_centavos ?? 0), 0);
  const semCusto = (dados ?? []).filter((e) => e.custo_motoboy_centavos === null).length;

  return (
    <>
      <Cabecalho titulo="Entregas" />
      {erro && <ErroComBotao erro={erro} aoTentar={recarregar} />}
      {!dados && !erro && <Carregando />}
      {dados && (
        <>
          <p class="linha-apoio numero">
            {pendentes.length} para entregar · {feitas.length} entregues hoje · frete cobrado {formatarReal(cobrado)} × motoboy {formatarReal(pago)}
            {semCusto > 0 && ` (${semCusto} sem o custo do motoboy)`}
          </p>
          {pendentes.length === 0 && <div class="cartao"><EstadoVazio icone={Truck}>Nenhuma entrega pendente.</EstadoVazio></div>}
          {[...grupos.entries()].map(([grupo, lista]) => (
            <section key={grupo} aria-label={grupo}>
              <h2 class="titulo-secao-simples">{grupo}</h2>
              <div class="lista-cartoes">
                {lista.map((e) => {
                  const passo = proximoPasso({ status_logistica: e.status_logistica, entrega_tipo: "entrega" });
                  return (
                    <article key={e.id} class="cartao cartao-pedido">
                      <a class="topo-pedido" href={link(`/pedidos/${e.id}`)}>
                        <b>{e.cliente_nome ?? "Cliente sem nome"}</b>
                        <span class="selo">{NOME_LOGISTICA[e.status_logistica]}</span>
                      </a>
                      <p class="apoio">{[e.endereco && `${e.endereco}${e.numero ? `, ${e.numero}` : ""}`, e.complemento, e.referencia].filter(Boolean).join(" · ") || "Endereço não informado"}</p>
                      <p class="apoio numero">Frete {formatarReal(e.frete_centavos)}{e.km !== null && ` · ${e.km} km`} · {e.status_pagamento === "pago" ? "pago" : `receber ${formatarReal(e.total_centavos)}`}</p>
                      <div class="botoes-pedido">
                        {passo && <button type="button" class="botao pequeno" onClick={() => mudarStatus(e.id, { logistica: passo.para }, recarregar)}>{passo.botao}</button>}
                        <a class="botao contorno pequeno" href={linkMapa(e)} target="_blank" rel="noopener noreferrer"><MapPin size={16} aria-hidden /> Mapa</a>
                        {e.cliente_whatsapp && <a class="botao contorno pequeno" href={linkWhatsapp(e.cliente_whatsapp, e.cliente_nome, e.order_nsu)} target="_blank" rel="noopener noreferrer"><MessageCircle size={16} aria-hidden /> WhatsApp</a>}
                      </div>
                    </article>
                  );
                })}
              </div>
            </section>
          ))}
        </>
      )}
    </>
  );
}
