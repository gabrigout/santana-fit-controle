// Uma cliente: dados, histórico de compras e botão de WhatsApp.
import { useEffect, useState } from "preact/hooks";
import { ArrowLeft, MessageCircle } from "lucide-preact";
import { enviar } from "../api";
import { avisarErro, avisarSalvo } from "../avisos";
import { useDados } from "../usarDados";
import { link } from "../navegacao";
import { Cabecalho, Carregando, ErroComBotao } from "../componentes/Comuns";
import { CartaoPedido } from "../componentes/CartaoPedido";
import { diasSemComprar } from "./Clientes";
import { formatarReal } from "../../compartilhado/dinheiro";
import { formatarWhatsapp } from "../../compartilhado/venda";
import type { Mudanca } from "../../compartilhado/produtos";
import type { Bairro, Cliente, DadosVenda, PedidoResumo } from "../../compartilhado/pedidos";

export function ClienteDetalhe({ id }: { id: number }) {
  const { dados: c, erro, recarregar } = useDados<Cliente & { historico: PedidoResumo[] }>(`/api/clientes/${id}`);
  const { dados: venda } = useDados<DadosVenda>("/api/venda/dados");
  const [f, setF] = useState<Record<string, string>>({});
  useEffect(() => {
    if (c) setF({ nome: c.nome, whatsapp: formatarWhatsapp(c.whatsapp), bairro_id: c.bairro_id ? String(c.bairro_id) : "", endereco: c.endereco ?? "", numero: c.numero ?? "", referencia: c.referencia ?? "", aniversario: c.aniversario ?? "", observacoes: c.observacoes ?? "" });
  }, [c]);
  const campo = (k: string) => (e: Event) => setF({ ...f, [k]: (e.target as HTMLInputElement).value });

  async function salvar(e: Event) {
    e.preventDefault();
    try {
      avisarSalvo(
        await enviar<Mudanca>("PATCH", `/api/clientes/${id}`, {
          nome: f.nome, whatsapp: f.whatsapp || null, bairro_id: f.bairro_id ? Number(f.bairro_id) : null, endereco: f.endereco, numero: f.numero,
          referencia: f.referencia, aniversario: f.aniversario || null, observacoes: f.observacoes,
        }),
        recarregar,
      );
      recarregar();
    } catch (erro) {
      avisarErro(erro);
    }
  }

  const bairros: Bairro[] = venda?.bairros ?? [];
  const dias = c ? diasSemComprar(c.ultima_compra) : null;

  return (
    <div class="tela-produto">
      <a class="voltar" href={link("/clientes")}><ArrowLeft size={18} aria-hidden /> Clientes</a>
      <Cabecalho titulo={c?.nome ?? "Cliente"} />
      {erro && <ErroComBotao erro={erro} aoTentar={recarregar} />}
      {!c && !erro && <Carregando linhas={2} />}
      {c && (
        <>
          <p class="linha-apoio numero">
            {c.pedidos} {c.pedidos === 1 ? "compra" : "compras"} · {formatarReal(c.total_centavos)} no total
            {c.atacado > 0 && ` · ${c.atacado} no atacado`}
            {dias !== null && ` · última há ${dias} ${dias === 1 ? "dia" : "dias"}`}
          </p>
          {c.whatsapp && (
            <div class="linha-acoes">
              <a class="botao" href={`https://wa.me/${c.whatsapp}?text=${encodeURIComponent(`Olá, ${c.nome.split(" ")[0]}! Aqui é da Santana Fit.`)}`} target="_blank" rel="noopener noreferrer">
                <MessageCircle size={18} aria-hidden /> Chamar no WhatsApp
              </a>
            </div>
          )}
          <form class="cartao formulario grade-campos" onSubmit={salvar}>
            <h2 class="titulo-cartao">Dados</h2>
            <div class="dupla">
              <div class="campo"><label for="c-nome">Nome</label><input id="c-nome" value={f.nome} maxLength={80} onInput={campo("nome")} /></div>
              <div class="campo"><label for="c-whats">WhatsApp</label><input id="c-whats" inputMode="tel" value={f.whatsapp} onInput={campo("whatsapp")} /></div>
            </div>
            <div class="campo">
              <label for="c-bairro">Bairro</label>
              <select id="c-bairro" value={f.bairro_id} onChange={campo("bairro_id")}>
                <option value="">Não informado</option>
                {bairros.map((b) => <option key={b.id} value={b.id}>{b.nome} ({b.regiao})</option>)}
              </select>
            </div>
            <div class="dupla">
              <div class="campo"><label for="c-end">Endereço</label><input id="c-end" value={f.endereco} maxLength={160} onInput={campo("endereco")} /></div>
              <div class="campo"><label for="c-num">Número</label><input id="c-num" value={f.numero} maxLength={20} onInput={campo("numero")} /></div>
            </div>
            <div class="campo"><label for="c-ref">Referência</label><input id="c-ref" value={f.referencia} maxLength={120} onInput={campo("referencia")} /></div>
            <div class="campo">
              <label for="c-aniv">Aniversário (opcional)</label>
              <input id="c-aniv" placeholder="MM-DD, ex.: 03-25" value={f.aniversario} maxLength={5} onInput={campo("aniversario")} />
            </div>
            <div class="campo"><label for="c-obs">Observações</label><textarea id="c-obs" rows={2} value={f.observacoes} maxLength={300} onInput={campo("observacoes")} /></div>
            <div class="barra-salvar"><button type="submit" class="botao">Salvar</button></div>
          </form>
          <h2 class="titulo-secao-simples">Compras</h2>
          <div class="lista-cartoes">
            {c.historico.map((p) => <CartaoPedido key={p.id} pedido={p} aoMudar={recarregar} />)}
          </div>
        </>
      )}
    </div>
  );
}
