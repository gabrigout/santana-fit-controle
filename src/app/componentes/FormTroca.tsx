// Troca, devolução ou crédito, a partir de um pedido pago (F6b).
import { useState } from "preact/hooks";
import { enviar } from "../api";
import { avisarErro, avisarSalvo } from "../avisos";
import { useDados } from "../usarDados";
import { Escolhas } from "./Comuns";
import { formatarReal } from "../../compartilhado/dinheiro";
import { dataHoraBelem } from "../../compartilhado/datas";
import { frasePorValor, NOME_TROCA, valorDaTroca, type ItemTroca, type Troca, type TipoTroca } from "../../compartilhado/trocas";
import type { DadosVenda } from "../../compartilhado/pedidos";
import type { Mudanca } from "../../compartilhado/produtos";

interface Dados {
  trocas: Troca[];
  podem_voltar: { variacao_id: number; nome: string; variacao: string; unit_centavos: number; qtd: number }[];
}

const rotuloPeca = (nome: string, variacao: string) => `${nome}${variacao && variacao !== "Único" ? ` (${variacao})` : ""}`;

/** Lista as trocas já feitas no pedido. */
export function TrocasDoPedido({ pedidoId, versao }: { pedidoId: number; versao: number }) {
  const { dados } = useDados<Dados>(`/api/pedidos/${pedidoId}/trocas?v=${versao}`);
  if (!dados || dados.trocas.length === 0) return null;
  return (
    <section class="cartao" aria-labelledby="titulo-trocas">
      <h2 class="titulo-cartao" id="titulo-trocas">Trocas e devoluções</h2>
      <ul class="historico">
        {dados.trocas.map((t) => (
          <li key={t.id}>
            <span class="qtd">•</span>
            <span class="o-que">
              {NOME_TROCA[t.tipo]}: {t.volta.map((i) => `${i.qtd}× ${rotuloPeca(i.nome, i.variacao)}${i.repor === false ? " (não voltou ao estoque)" : ""}`).join(", ")}
              {t.sai.length > 0 && <> por {t.sai.map((i) => `${i.qtd}× ${rotuloPeca(i.nome, i.variacao)}`).join(", ")}</>} · {frasePorValor(t.tipo, t.valor_centavos, formatarReal)} · {t.motivo}
            </span>
            <span class="quando">{dataHoraBelem(t.criado_em)} · {t.criado_por.split("@")[0]}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}

export function FormTroca({ pedidoId, aoSalvar, aoFechar }: { pedidoId: number; aoSalvar: () => void; aoFechar: () => void }) {
  const { dados } = useDados<Dados>(`/api/pedidos/${pedidoId}/trocas`);
  const { dados: catalogo } = useDados<DadosVenda>("/api/venda/dados");
  const [tipo, setTipo] = useState<TipoTroca>("devolucao");
  const [motivo, setMotivo] = useState("");
  const [volta, setVolta] = useState<Record<number, { qtd: number; repor: boolean }>>({});
  const [novaVar, setNovaVar] = useState<number | "">("");
  const [novaQtd, setNovaQtd] = useState(1);
  const [salvando, setSalvando] = useState(false);

  if (!dados) return <p class="linha-apoio">Carregando…</p>;
  if (dados.podem_voltar.length === 0) {
    return (
      <div class="cartao">
        <p>Todas as peças deste pedido já voltaram.</p>
        <button type="button" class="botao contorno" onClick={aoFechar}>Fechar</button>
      </div>
    );
  }

  const escolhidas: ItemTroca[] = dados.podem_voltar
    .filter((p) => (volta[p.variacao_id]?.qtd ?? 0) > 0)
    .map((p) => ({ variacao_id: p.variacao_id, nome: p.nome, variacao: p.variacao, qtd: volta[p.variacao_id]!.qtd, unit_centavos: p.unit_centavos, repor: volta[p.variacao_id]!.repor }));
  const novas: ItemTroca[] = [];
  if (tipo === "troca" && novaVar !== "" && catalogo) {
    for (const prod of catalogo.produtos) {
      const v = prod.variacoes.find((x) => x.id === novaVar);
      if (v) novas.push({ variacao_id: v.id, nome: prod.nome, variacao: [v.tamanho, v.cor].filter(Boolean).join(" · "), qtd: novaQtd, unit_centavos: prod.preco_centavos });
    }
  }
  const valor = valorDaTroca(tipo, escolhidas, novas);
  const pronto = escolhidas.length > 0 && motivo.trim().length >= 3 && (tipo !== "troca" || novas.length > 0);

  async function salvar(e: Event) {
    e.preventDefault();
    setSalvando(true);
    try {
      const r = await enviar<Mudanca>("POST", `/api/pedidos/${pedidoId}/trocas`, {
        tipo,
        motivo,
        volta: escolhidas.map((i) => ({ variacao_id: i.variacao_id, qtd: i.qtd, repor: i.repor !== false })),
        sai: novas.map((i) => ({ variacao_id: i.variacao_id, qtd: i.qtd })),
      });
      avisarSalvo(r);
      aoSalvar();
    } catch (err) {
      avisarErro(err);
    } finally {
      setSalvando(false);
    }
  }

  return (
    <form class="cartao grade-campos" onSubmit={salvar}>
      <h2 class="titulo-cartao">Troca ou devolução</h2>
      <Escolhas<TipoTroca> rotulo="O que a cliente quer?" valor={tipo} aoMudar={setTipo}
        opcoes={[{ valor: "devolucao", texto: "Devolver" }, { valor: "troca", texto: "Trocar" }, { valor: "credito", texto: "Crédito na loja" }]} />
      <fieldset class="campo">
        <legend>Peças que voltam</legend>
        <ul class="itens-pedido">
          {dados.podem_voltar.map((p) => {
            const v = volta[p.variacao_id] ?? { qtd: 0, repor: true };
            return (
              <li key={p.variacao_id}>
                <span>{rotuloPeca(p.nome, p.variacao)} <span class="apoio">· {formatarReal(p.unit_centavos)} cada</span></span>
                <select aria-label={`Quantas peças de ${p.nome} voltam`} value={v.qtd} onChange={(e) => setVolta({ ...volta, [p.variacao_id]: { ...v, qtd: Number((e.target as HTMLSelectElement).value) } })}>
                  {Array.from({ length: p.qtd + 1 }, (_, n) => <option key={n} value={n}>{n}</option>)}
                </select>
              </li>
            );
          })}
        </ul>
      </fieldset>
      {escolhidas.length > 0 && (
        <label class="apoio">
          <input type="checkbox" checked={escolhidas.every((i) => i.repor !== false)}
            onChange={(e) => { const repor = (e.target as HTMLInputElement).checked; setVolta(Object.fromEntries(Object.entries(volta).map(([k, x]) => [k, { ...x, repor }]))); }} />{" "}
          As peças voltam para a prateleira (desmarque se vieram com defeito)
        </label>
      )}
      {tipo === "troca" && (
        <div class="campo">
          <label for="peca-nova">Peça nova que a cliente leva</label>
          <select id="peca-nova" value={novaVar} onChange={(e) => setNovaVar((e.target as HTMLSelectElement).value === "" ? "" : Number((e.target as HTMLSelectElement).value))}>
            <option value="">Escolha…</option>
            {catalogo?.produtos.flatMap((prod) =>
              prod.variacoes.map((v) => (
                <option key={v.id} value={v.id}>{rotuloPeca(prod.nome, [v.tamanho, v.cor].filter(Boolean).join(" · "))} · {formatarReal(prod.preco_centavos)}</option>
              )),
            )}
          </select>
          {novaVar !== "" && (
            <input type="number" inputMode="numeric" min={1} max={50} aria-label="Quantas peças novas" value={novaQtd} onInput={(e) => setNovaQtd(Math.max(1, Number((e.target as HTMLInputElement).value) || 1))} />
          )}
        </div>
      )}
      <div class="campo">
        <label for="motivo-troca">Motivo</label>
        <input id="motivo-troca" value={motivo} maxLength={200} placeholder="Ex.: não serviu, tamanho errado" onInput={(e) => setMotivo((e.target as HTMLInputElement).value)} />
      </div>
      {escolhidas.length > 0 && <p class="situacao bom numero">{frasePorValor(tipo, valor, formatarReal)}</p>}
      <div class="linha-acoes">
        <button type="submit" class="botao" disabled={!pronto || salvando}>Registrar</button>
        <button type="button" class="botao contorno" onClick={aoFechar}>Voltar</button>
      </div>
    </form>
  );
}
