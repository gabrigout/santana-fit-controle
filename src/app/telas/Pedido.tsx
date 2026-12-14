// Um pedido: itens, valores, cliente, entrega, pagamento, histórico e ações.
import { useState } from "preact/hooks";
import { ArrowLeft, MapPin, MessageCircle, Printer, Repeat2, XCircle } from "lucide-preact";
import { enviar } from "../api";
import { avisarErro, avisarSalvo } from "../avisos";
import { useDados } from "../usarDados";
import { link } from "../navegacao";
import { Cabecalho, Carregando, ErroComBotao } from "../componentes/Comuns";
import { FormTroca, TrocasDoPedido } from "../componentes/FormTroca";
import { linkWhatsapp, mudarStatus } from "../componentes/CartaoPedido";
import { formatarReal } from "../../compartilhado/dinheiro";
import { dataHoraBelem, diaEMes } from "../../compartilhado/datas";
import { centavosParaTexto, paraCentavos, type Mudanca } from "../../compartilhado/produtos";
import { formatarWhatsapp, NOME_LOGISTICA, NOME_ORIGEM, NOME_PAGAMENTO, proximoPasso } from "../../compartilhado/venda";
import type { PedidoDetalhe } from "../../compartilhado/pedidos";

const ACOES: Record<string, string> = {
  "pedido.criou": "Pedido lançado",
  "pedido.alterou": "Situação mudou",
  "pedido.cancelou": "Pedido cancelado",
  "troca.criou": "Troca ou devolução registrada",
  "entrega.alterou": "Entrega atualizada",
  "site.pedido_criado": "Cliente fez o pedido no site",
  "site.pedido_pago": "Pago no site",
  "site.pedido_estornado": "Estornado no site",
  "site.pedido_cancelado": "Pagamento cancelado no site",
  desfez: "Mudança desfeita",
};

export function linkMapa(p: Pick<PedidoDetalhe, "endereco" | "numero" | "bairro" | "regiao">) {
  const cidade = p.regiao === "Ananindeua" || p.regiao === "Marituba" || p.regiao === "Benevides" ? p.regiao : "Belém";
  const q = [p.endereco && `${p.endereco}${p.numero ? `, ${p.numero}` : ""}`, p.bairro, `${cidade} - PA`].filter(Boolean).join(", ");
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(q)}`;
}

export function Pedido({ id }: { id: number }) {
  const { dados: p, erro, recarregar } = useDados<PedidoDetalhe>(`/api/pedidos/${id}`);
  const [cancelando, setCancelando] = useState(false);
  const [motivo, setMotivo] = useState("");
  const [custo, setCusto] = useState<string | null>(null);
  const [trocando, setTrocando] = useState(false);
  const [versaoTrocas, setVersaoTrocas] = useState(0);

  async function acao(metodo: "POST" | "PATCH", caminho: string, corpo: unknown) {
    try {
      avisarSalvo(await enviar<Mudanca>(metodo, caminho, corpo), recarregar);
      recarregar();
      return true;
    } catch (e) {
      avisarErro(e);
      return false;
    }
  }

  return (
    <div class="tela-pedido">
      <a class="voltar" href={link("/pedidos")}><ArrowLeft size={18} aria-hidden /> Pedidos</a>
      <Cabecalho titulo={p ? (p.cliente_nome ?? "Cliente sem nome") : "Pedido"} />
      {erro && <ErroComBotao erro={erro} aoTentar={recarregar} />}
      {!p && !erro && <Carregando linhas={2} />}
      {p && (
        <>
          <p class="linha-apoio">
            <span class="numero">{p.order_nsu}</span> · {diaEMes(p.data_venda)} · {NOME_ORIGEM[p.origem]} ·{" "}
            <span class={`selo ${p.status_logistica === "cancelado" ? "esgotado" : ""}`}>{NOME_LOGISTICA[p.status_logistica]}</span>
          </p>

          {p.status_logistica !== "cancelado" && (
            <div class="botoes-pedido grande">
              {(() => {
                const passo = proximoPasso(p);
                return passo && <button type="button" class="botao" onClick={() => mudarStatus(p.id, { logistica: passo.para }, recarregar)}>{passo.botao}</button>;
              })()}
              {p.status_pagamento === "aguardando" && (
                <button type="button" class="botao contorno" onClick={() => mudarStatus(p.id, { pago: true }, recarregar)}>Recebi o pagamento</button>
              )}
              {p.cliente_whatsapp && (
                <a class="botao contorno" href={linkWhatsapp(p.cliente_whatsapp, p.cliente_nome, p.order_nsu)} target="_blank" rel="noopener noreferrer"><MessageCircle size={18} aria-hidden /> WhatsApp</a>
              )}
              <a class="botao contorno" href={link(`/pedidos/${p.id}/romaneio`)}><Printer size={18} aria-hidden /> Romaneio</a>
            </div>
          )}

          <section class="cartao" aria-labelledby="titulo-itens">
            <h2 class="titulo-cartao" id="titulo-itens">Itens</h2>
            <ul class="itens-pedido">
              {p.itens_lista.map((i) => (
                <li key={i.id}>
                  <span>{i.qtd}× {i.nome_snapshot}{i.variacao_snapshot && i.variacao_snapshot !== "Único" ? ` (${i.variacao_snapshot})` : ""}{i.ajuste_motivo && <span class="apoio"> · preço ajustado: {i.ajuste_motivo}</span>}</span>
                  <span class="numero">{formatarReal(i.unit_centavos * i.qtd)}</span>
                </li>
              ))}
            </ul>
            <dl class="totais numero">
              <div><dt>Itens ({p.preco_tipo})</dt><dd>{formatarReal(p.subtotal_centavos)}</dd></div>
              {p.desconto_centavos > 0 && <div><dt>Desconto</dt><dd>−{formatarReal(p.desconto_centavos)}</dd></div>}
              {p.acrescimo_centavos > 0 && <div><dt>Acréscimo do cartão</dt><dd>{formatarReal(p.acrescimo_centavos)}</dd></div>}
              {p.frete_centavos > 0 && <div><dt>Frete</dt><dd>{formatarReal(p.frete_centavos)}</dd></div>}
              <div class="total"><dt>Total</dt><dd>{formatarReal(p.total_centavos)}</dd></div>
            </dl>
            <p class="apoio">
              {p.metodo ? NOME_PAGAMENTO[p.metodo] : "Pagamento"}
              {p.pagamento?.canal === "infinitepay" && ` no site${p.pagamento.parcelas > 1 ? ` em ${p.pagamento.parcelas}×` : ""}`} ·{" "}
              {p.status_pagamento === "pago"
                ? `pago${p.pago_em ? ` em ${dataHoraBelem(p.pago_em)}` : ""}`
                : p.status_pagamento === "aguardando"
                  ? p.origem === "site" ? "a cliente ainda não pagou no site" : "a receber"
                  : p.status_pagamento}
              {p.pagamento?.comprovante_url && (
                <> · <a href={p.pagamento.comprovante_url} target="_blank" rel="noopener noreferrer">comprovante</a></>
              )}
            </p>
            {p.taxa_pagamento_centavos > 0 && <p class="apoio">Taxa paga: {formatarReal(p.taxa_pagamento_centavos)}</p>}
          </section>

          <section class="cartao" aria-labelledby="titulo-cliente">
            <h2 class="titulo-cartao" id="titulo-cliente">{p.entrega_tipo === "entrega" ? "Entrega" : "Retirada na loja"}</h2>
            <p>
              {p.cliente_id ? <a href={link(`/clientes/${p.cliente_id}`)}>{p.cliente_nome}</a> : "Cliente sem nome"}
              {p.cliente_whatsapp && ` · ${formatarWhatsapp(p.cliente_whatsapp)}`}
            </p>
            {p.entrega_tipo === "entrega" && (
              <>
                <p>
                  {[p.endereco && `${p.endereco}${p.numero ? `, ${p.numero}` : ""}`, p.complemento, p.bairro, p.regiao].filter(Boolean).join(" · ") || "Endereço não informado"}
                  {p.referencia && <span class="apoio"> · {p.referencia}</span>}
                </p>
                <a class="botao contorno pequeno" href={linkMapa(p)} target="_blank" rel="noopener noreferrer"><MapPin size={16} aria-hidden /> Abrir no mapa</a>
                <form class="linha-campo" onSubmit={(e) => { e.preventDefault(); const v = custo === null ? null : paraCentavos(custo); if (custo !== null && v === null) return avisarErro(new Error("Valor inválido.")); void acao("PATCH", `/api/pedidos/${p.id}/entrega`, { custo_motoboy_centavos: v }); }}>
                  <input aria-label="Quanto o motoboy cobrou (R$)" inputMode="decimal" placeholder="Quanto o motoboy cobrou (R$)"
                    value={custo ?? centavosParaTexto(p.entrega?.custo_motoboy_centavos ?? null)} onInput={(e) => setCusto((e.target as HTMLInputElement).value)} />
                  <button type="submit" class="botao contorno">Salvar</button>
                </form>
                {p.entrega?.custo_motoboy_centavos != null && (
                  <p class={`apoio ${p.entrega.custo_motoboy_centavos > p.frete_centavos ? "situacao problema" : "situacao bom"}`}>
                    Frete cobrado {formatarReal(p.frete_centavos)} × motoboy {formatarReal(p.entrega.custo_motoboy_centavos)}:{" "}
                    {p.entrega.custo_motoboy_centavos > p.frete_centavos ? `prejuízo de ${formatarReal(p.entrega.custo_motoboy_centavos - p.frete_centavos)}` : "a entrega se pagou"}
                  </p>
                )}
              </>
            )}
            {p.observacoes && <p class="apoio">Observação: {p.observacoes}</p>}
          </section>

          <section class="cartao" aria-labelledby="titulo-hist">
            <h2 class="titulo-cartao" id="titulo-hist">Histórico</h2>
            <ul class="historico">
              {p.historico.map((h, i) => (
                <li key={i}>
                  <span class="qtd">•</span>
                  <span class="o-que">{ACOES[h.acao] ?? h.acao}{h.acao === "pedido.alterou" && h.depois ? `: ${Object.entries(JSON.parse(h.depois)).map(([, v]) => NOME_LOGISTICA[v as keyof typeof NOME_LOGISTICA] ?? (v === "pago" ? "pago" : String(v))).join(", ")}` : ""}</span>
                  <span class="quando">{dataHoraBelem(h.em)} · {h.usuario_email.split("@")[0]}</span>
                </li>
              ))}
            </ul>
          </section>

          <TrocasDoPedido pedidoId={p.id} versao={versaoTrocas} />
          {p.status_logistica !== "cancelado" && p.status_pagamento === "pago" && (
            trocando ? (
              <FormTroca pedidoId={p.id} aoFechar={() => setTrocando(false)} aoSalvar={() => { setTrocando(false); setVersaoTrocas((v) => v + 1); recarregar(); }} />
            ) : (
              <div class="linha-acoes">
                <button type="button" class="botao contorno" onClick={() => setTrocando(true)}><Repeat2 size={18} aria-hidden /> Troca ou devolução</button>
              </div>
            )
          )}

          {p.status_logistica !== "cancelado" && (
            cancelando ? (
              <form class="cartao grade-campos" onSubmit={async (e) => { e.preventDefault(); if (await acao("POST", `/api/pedidos/${p.id}/cancelar`, { motivo })) setCancelando(false); }}>
                <div class="campo">
                  <label for="motivo-cancelar">Por que cancelar? As peças voltam ao estoque.</label>
                  <input id="motivo-cancelar" value={motivo} maxLength={200} onInput={(e) => setMotivo((e.target as HTMLInputElement).value)} autoFocus />
                </div>
                <div class="linha-acoes">
                  <button type="submit" class="botao perigo" disabled={motivo.trim().length < 3}>Cancelar o pedido</button>
                  <button type="button" class="botao contorno" onClick={() => setCancelando(false)}>Voltar</button>
                </div>
              </form>
            ) : (
              <div class="linha-acoes">
                <button type="button" class="botao contorno" onClick={() => setCancelando(true)}><XCircle size={18} aria-hidden /> Cancelar pedido</button>
              </div>
            )
          )}
        </>
      )}
    </div>
  );
}
