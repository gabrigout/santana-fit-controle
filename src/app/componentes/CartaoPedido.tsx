// Um pedido em andamento: quem, quanto, o que falta fazer, com os botões no jeito da dona.
import { MessageCircle } from "lucide-preact";
import { enviar } from "../api";
import { avisarErro, avisarSalvo } from "../avisos";
import { link } from "../navegacao";
import { formatarReal } from "../../compartilhado/dinheiro";
import { diaEMes } from "../../compartilhado/datas";
import { NOME_LOGISTICA, NOME_ORIGEM, NOME_PAGAMENTO, proximoPasso } from "../../compartilhado/venda";
import type { Mudanca } from "../../compartilhado/produtos";
import type { PedidoResumo } from "../../compartilhado/pedidos";

export function linkWhatsapp(numero: string, nome: string | null, nsu: string) {
  const texto = `Olá${nome ? `, ${nome.split(" ")[0]}` : ""}! Aqui é da Santana Fit, sobre o seu pedido ${nsu}.`;
  return `https://wa.me/${numero}?text=${encodeURIComponent(texto)}`;
}

export async function mudarStatus(id: number, corpo: Record<string, unknown>, depois: () => void) {
  try {
    avisarSalvo(await enviar<Mudanca>("POST", `/api/pedidos/${id}/status`, corpo), depois);
    depois();
  } catch (e) {
    avisarErro(e);
  }
}

const selo = (p: PedidoResumo) =>
  p.status_logistica === "novo" || p.status_logistica === "separando" ? "atencao" : p.status_logistica === "entregue" || p.status_logistica === "retirado" ? "ok" : "";

export function CartaoPedido({ pedido: p, aoMudar }: { pedido: PedidoResumo; aoMudar: () => void }) {
  const passo = proximoPasso(p);
  return (
    <article class="cartao cartao-pedido" aria-labelledby={`ped-${p.id}`}>
      <a class="topo-pedido" href={link(`/pedidos/${p.id}`)}>
        <b id={`ped-${p.id}`}>{p.cliente_nome ?? "Cliente sem nome"} · <span class="numero">{formatarReal(p.total_centavos)}</span></b>
        <span class={`selo ${selo(p)}`}>{NOME_LOGISTICA[p.status_logistica]}</span>
      </a>
      <p class="apoio">
        {diaEMes(p.data_venda)} · {NOME_ORIGEM[p.origem]} · {p.itens}
      </p>
      <p class="apoio">
        {p.entrega_tipo === "entrega" ? `Entrega · ${p.bairro ?? "bairro não informado"}` : "Retirada na loja"} ·{" "}
        {p.metodo ? NOME_PAGAMENTO[p.metodo] : "pagamento"} · <b class={p.status_pagamento === "pago" ? "situacao bom" : "situacao atencao"}>{p.status_pagamento === "pago" ? "pago" : "a receber"}</b>
      </p>
      <div class="botoes-pedido">
        {passo && (
          <button type="button" class="botao pequeno" onClick={() => mudarStatus(p.id, { logistica: passo.para }, aoMudar)}>{passo.botao}</button>
        )}
        {p.status_pagamento === "aguardando" && (
          <button type="button" class="botao contorno pequeno" onClick={() => mudarStatus(p.id, { pago: true }, aoMudar)}>Recebi o pagamento</button>
        )}
        {p.cliente_whatsapp && (
          <a class="botao contorno pequeno" href={linkWhatsapp(p.cliente_whatsapp, p.cliente_nome, p.order_nsu)} target="_blank" rel="noopener noreferrer">
            <MessageCircle size={16} aria-hidden /> WhatsApp
          </a>
        )}
      </div>
    </article>
  );
}
