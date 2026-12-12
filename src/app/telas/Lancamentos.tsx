// Lançamentos do mês: vendas e despesas numa lista só. Nada se apaga: cancelar fica no pedido.
import { useState } from "preact/hooks";
import { Banknote } from "lucide-preact";
import { useDados } from "../usarDados";
import { link } from "../navegacao";
import { Cabecalho, Carregando, ErroComBotao } from "../componentes/Comuns";
import { EstadoVazio } from "../componentes/EstadoVazio";
import { formatarReal } from "../../compartilhado/dinheiro";
import { diaEMes, mesAtualBelem } from "../../compartilhado/datas";
import type { Lancamento } from "../../compartilhado/pedidos";
import type { MesDisponivel } from "../../compartilhado/tipos";

export function Lancamentos() {
  const [mes, setMes] = useState(mesAtualBelem());
  const { dados: meses } = useDados<MesDisponivel[]>("/api/meses");
  const { dados, erro, recarregar } = useDados<Lancamento[]>(`/api/lancamentos?mes=${mes}`);
  return (
    <>
      <Cabecalho titulo="Lançamentos">
        {meses && (
          <label class="seletor-mes">
            <span class="so-leitor">Mês</span>
            <select value={mes} onChange={(e) => setMes((e.target as HTMLSelectElement).value)}>
              {meses.map((m) => <option key={m.mes} value={m.mes}>{m.nome.charAt(0).toUpperCase() + m.nome.slice(1)}</option>)}
            </select>
          </label>
        )}
      </Cabecalho>
      <p class="linha-apoio">Para cancelar uma venda, abra o pedido. Nada é apagado: o cancelamento fica registrado.</p>
      {erro && <ErroComBotao erro={erro} aoTentar={recarregar} />}
      {!dados && !erro && <Carregando />}
      {dados && dados.length === 0 && <div class="cartao"><EstadoVazio icone={Banknote}>Nenhum lançamento neste mês.</EstadoVazio></div>}
      {dados && dados.length > 0 && (
        <div class="cartao tabela-rolavel">
          <table class="tabela-lancamentos">
            <thead><tr><th>Data</th><th>Lançamento</th><th class="direita">Valor</th></tr></thead>
            <tbody>
              {dados.map((l) => (
                <tr key={`${l.tipo}-${l.id}`} class={l.cancelado ? "cancelado" : ""}>
                  <td class="numero">{diaEMes(l.data)}</td>
                  <td>
                    {l.tipo === "venda" ? <a href={link(`/pedidos/${l.id}`)}>{l.descricao}</a> : l.descricao}
                    <span class="apoio"> · {l.cancelado ? "cancelado" : l.situacao === "aguardando" ? "a receber" : l.situacao}</span>
                  </td>
                  <td class={`numero direita ${l.tipo === "venda" ? "entra" : "sai"}`}>{l.tipo === "venda" ? "+ " : "− "}{formatarReal(l.valor_centavos)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
