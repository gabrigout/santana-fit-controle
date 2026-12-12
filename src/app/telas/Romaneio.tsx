// Romaneio: a folha que vai com a entrega (ou fica na sacola da retirada). Feita para imprimir.
import { ArrowLeft, Printer } from "lucide-preact";
import { useDados } from "../usarDados";
import { link } from "../navegacao";
import { Carregando, ErroComBotao } from "../componentes/Comuns";
import { formatarReal } from "../../compartilhado/dinheiro";
import { diaEMes } from "../../compartilhado/datas";
import { formatarWhatsapp, NOME_PAGAMENTO } from "../../compartilhado/venda";
import type { PedidoDetalhe } from "../../compartilhado/pedidos";

export function Romaneio({ id }: { id: number }) {
  const { dados: p, erro, recarregar } = useDados<PedidoDetalhe>(`/api/pedidos/${id}`);
  const { dados: site } = useDados<{ whatsapp: string }>("/api/site");
  return (
    <div class="tela-romaneio">
      <div class="nao-imprimir linha-acoes">
        <a class="voltar" href={link(`/pedidos/${id}`)}><ArrowLeft size={18} aria-hidden /> Pedido</a>
        <button type="button" class="botao" onClick={() => print()}><Printer size={18} aria-hidden /> Imprimir</button>
      </div>
      {erro && <ErroComBotao erro={erro} aoTentar={recarregar} />}
      {!p && !erro && <Carregando linhas={1} />}
      {p && (
        <article class="romaneio">
          <header>
            <b class="marca-romaneio">Santana Fit</b>
            <span>Romaneio · <span class="numero">{p.order_nsu}</span> · {diaEMes(p.data_venda)}</span>
          </header>
          <section>
            <h2>{p.entrega_tipo === "entrega" ? "Entregar para" : "Retirada na loja"}</h2>
            <p class="grande">{p.cliente_nome ?? "Cliente sem nome"}{p.cliente_whatsapp && ` · ${formatarWhatsapp(p.cliente_whatsapp)}`}</p>
            {p.entrega_tipo === "entrega" && (
              <p class="grande">
                {[p.endereco && `${p.endereco}${p.numero ? `, ${p.numero}` : ""}`, p.complemento].filter(Boolean).join(" · ")}
                <br />
                {[p.bairro, p.regiao].filter(Boolean).join(" · ")}
                {p.referencia && <><br />Referência: {p.referencia}</>}
              </p>
            )}
          </section>
          <section>
            <h2>Peças</h2>
            <table>
              <tbody>
                {p.itens_lista.map((i) => (
                  <tr key={i.id}>
                    <td class="qtd-romaneio">{i.qtd}×</td>
                    <td>{i.nome_snapshot}{i.variacao_snapshot && i.variacao_snapshot !== "Único" ? ` (${i.variacao_snapshot})` : ""}</td>
                    <td class="numero direita">{formatarReal(i.unit_centavos * i.qtd)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
          <section class="pagamento-romaneio">
            <p>Total: <b class="numero">{formatarReal(p.total_centavos)}</b>{p.frete_centavos > 0 && ` (frete ${formatarReal(p.frete_centavos)})`}</p>
            <p class="grande">
              {p.status_pagamento === "pago" ? "PAGO" : `A RECEBER na entrega: ${formatarReal(p.total_centavos)}`} · {p.metodo ? NOME_PAGAMENTO[p.metodo] : ""}
            </p>
            {p.observacoes && <p>Observação: {p.observacoes}</p>}
          </section>
          <footer>Santana Fit · Tv. Estrela, 604, Pedreira · Belém-PA{site?.whatsapp && ` · WhatsApp ${formatarWhatsapp(site.whatsapp)}`}</footer>
        </article>
      )}
    </div>
  );
}
