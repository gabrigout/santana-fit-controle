// Despesas: lançar em poucos toques, contas a pagar e a lista do mês. Nada se apaga: cancelar fica registrado.
import { useMemo, useState } from "preact/hooks";
import { CircleAlert, Plus, ReceiptText, Trash2 } from "lucide-preact";
import { enviar, FalhaApi } from "../api";
import { avisarErro, avisarSalvo } from "../avisos";
import { useDados } from "../usarDados";
import { link } from "../navegacao";
import { Cabecalho, Carregando, ErroComBotao, Escolhas, SeletorMes } from "../componentes/Comuns";
import { EstadoVazio } from "../componentes/EstadoVazio";
import { formatarReal } from "../../compartilhado/dinheiro";
import { diaEMes, hojeBelem, mesAtualBelem } from "../../compartilhado/datas";
import { CATEGORIAS_DESPESA, NOME_CATEGORIA, situacaoConta, type CategoriaDespesa, type Despesa } from "../../compartilhado/financeiro";
import { paraCentavos, type Mudanca } from "../../compartilhado/produtos";
import type { DadosVenda } from "../../compartilhado/pedidos";
import type { MesDisponivel } from "../../compartilhado/tipos";

type DespesaLista = Despesa & { pecas_estoque: number };
interface Resposta { mes: string; nomeMes: string; despesas: DespesaLista[]; contas: DespesaLista[] }
interface Entrada { variacao_id: string; qtd: string }

const CATEGORIAS = CATEGORIAS_DESPESA.map((c) => ({ valor: c, texto: NOME_CATEGORIA[c] }));
const nomeTamanho = (v: { tamanho: string; cor: string }) => [v.tamanho, v.cor].filter(Boolean).join(" · ") || "sem tamanho";

function textoVencimento(d: Pick<Despesa, "pago" | "vencimento" | "cancelado_em">, hoje: string) {
  const s = situacaoConta(d, hoje);
  if (s === "atrasada") return { classe: "atrasada", texto: `atrasada desde ${diaEMes(d.vencimento!)}` };
  if (s === "hoje") return { classe: "hoje", texto: "vence hoje" };
  return { classe: "", texto: d.vencimento ? `vence ${diaEMes(d.vencimento)}` : "sem vencimento" };
}

function NovaDespesa({ aoSalvar }: { aoSalvar: () => void }) {
  const hoje = hojeBelem();
  const vazio = { valor: "", descricao: "", fornecedor: "", data: hoje, vencimento: "" };
  const [f, setF] = useState(vazio);
  const [categoria, setCategoria] = useState<CategoriaDespesa>("embalagem");
  const [pago, setPago] = useState(true);
  const [entradas, setEntradas] = useState<Entrada[]>([]);
  const [enviando, setEnviando] = useState(false);
  const { dados: venda } = useDados<DadosVenda>(categoria === "mercadoria" ? "/api/venda/dados" : null);
  const campo = (k: keyof typeof vazio) => (e: Event) => setF({ ...f, [k]: (e.target as HTMLInputElement).value });

  const variacoes = useMemo(
    () => (venda?.produtos ?? []).flatMap((p) => p.variacoes.map((v) => ({ id: v.id, texto: `${p.nome} · ${nomeTamanho(v)}`, contado: v.estoque !== null }))),
    [venda],
  );
  const naoContadas = entradas.filter((e) => e.variacao_id && !variacoes.find((v) => String(v.id) === e.variacao_id)?.contado).length;

  async function salvar(e: Event) {
    e.preventDefault();
    const valor = paraCentavos(f.valor);
    if (!valor) return avisarErro(new FalhaApi("Digite o valor, por exemplo 45,90."));
    const estoque = categoria === "mercadoria"
      ? entradas.filter((x) => x.variacao_id && Number(x.qtd) > 0).map((x) => ({ variacao_id: Number(x.variacao_id), qtd: Math.round(Number(x.qtd)) }))
      : [];
    setEnviando(true);
    try {
      const r = await enviar<Mudanca>("POST", "/api/despesas", {
        valor_centavos: valor, categoria, descricao: f.descricao, fornecedor: f.fornecedor || null, data: f.data || hoje,
        pago, vencimento: pago ? null : f.vencimento || null, estoque: estoque.length ? estoque : undefined,
      });
      avisarSalvo(r, aoSalvar);
      setF({ ...vazio, data: f.data });
      setEntradas([]);
      aoSalvar();
    } catch (erro) {
      avisarErro(erro);
    } finally {
      setEnviando(false);
    }
  }

  return (
    <form class="cartao formulario grade-campos" onSubmit={salvar}>
      <h2 class="titulo-cartao">Nova despesa</h2>
      <div class="dupla">
        <div class="campo">
          <label for="d-valor">Valor (R$)</label>
          <input id="d-valor" inputMode="decimal" placeholder="0,00" required value={f.valor} onInput={campo("valor")} />
        </div>
        <div class="campo">
          <label for="d-data">Data</label>
          <input id="d-data" type="date" max={hoje} value={f.data} onInput={campo("data")} />
        </div>
      </div>
      <Escolhas rotulo="Categoria" opcoes={CATEGORIAS} valor={categoria} aoMudar={setCategoria} />
      {categoria === "frete_motoboy" && (
        <p class="ajuda">Motoboy de um pedido? Anote no próprio pedido, em <a href={link("/entregas")}>Entregas</a>, para não contar duas vezes no lucro.</p>
      )}
      <div class="campo">
        <label for="d-desc">O que foi</label>
        <input id="d-desc" required minLength={2} maxLength={120} placeholder="Ex.: sacolas e etiquetas" value={f.descricao} onInput={campo("descricao")} />
      </div>
      <div class="campo">
        <label for="d-forn">Fornecedor (opcional)</label>
        <input id="d-forn" maxLength={80} value={f.fornecedor} onInput={campo("fornecedor")} />
      </div>
      <label class="interruptor">
        <input type="checkbox" checked={pago} onChange={(e) => setPago((e.target as HTMLInputElement).checked)} />
        Já está paga
      </label>
      {!pago && (
        <div class="campo">
          <label for="d-venc">Vencimento</label>
          <input id="d-venc" type="date" value={f.vencimento} onInput={campo("vencimento")} />
          <span class="ajuda">Fica em "Contas a pagar" até você marcar como paga.</span>
        </div>
      )}
      {categoria === "mercadoria" && (
        <fieldset class="campo">
          <legend>Dar entrada no estoque (opcional)</legend>
          <div class="entradas-estoque">
            {entradas.map((en, i) => (
              <div class="linha-entrada" key={i}>
                <label class="so-leitor" for={`en-v-${i}`}>Produto e tamanho</label>
                <select id={`en-v-${i}`} style={{ gridColumn: "span 2" }} value={en.variacao_id}
                  onChange={(e) => setEntradas(entradas.map((x, j) => (j === i ? { ...x, variacao_id: (e.target as HTMLSelectElement).value } : x)))}>
                  <option value="">Escolha o produto</option>
                  {variacoes.map((v) => <option key={v.id} value={v.id}>{v.texto}</option>)}
                </select>
                <label class="so-leitor" for={`en-q-${i}`}>Quantidade</label>
                <input id={`en-q-${i}`} type="number" min={1} max={1000} inputMode="numeric" value={en.qtd}
                  onInput={(e) => setEntradas(entradas.map((x, j) => (j === i ? { ...x, qtd: (e.target as HTMLInputElement).value } : x)))} />
                <button type="button" class="botao-icone" aria-label="Tirar esta linha" onClick={() => setEntradas(entradas.filter((_, j) => j !== i))}>
                  <Trash2 size={18} aria-hidden />
                </button>
              </div>
            ))}
            <button type="button" class="botao contorno" onClick={() => setEntradas([...entradas, { variacao_id: "", qtd: "1" }])}>
              <Plus size={16} aria-hidden /> Adicionar peças
            </button>
            {naoContadas > 0 && <span class="ajuda">Tamanho ainda não contado: o estoque passa a contar a partir desta entrada.</span>}
          </div>
        </fieldset>
      )}
      <div class="barra-salvar">
        <button type="submit" class="botao" disabled={enviando}>{enviando ? "Salvando…" : "Lançar despesa"}</button>
      </div>
    </form>
  );
}

function ContasAPagar({ contas, aoMudar }: { contas: DespesaLista[]; aoMudar: () => void }) {
  const hoje = hojeBelem();
  async function pagar(d: DespesaLista) {
    try {
      avisarSalvo(await enviar<Mudanca>("PATCH", `/api/despesas/${d.id}`, { pago: true }), aoMudar);
      aoMudar();
    } catch (e) {
      avisarErro(e);
    }
  }
  const total = contas.reduce((s, c) => s + c.valor_centavos, 0);
  return (
    <section class="cartao" aria-labelledby="contas-titulo">
      <h2 class="titulo-cartao" id="contas-titulo">Contas a pagar</h2>
      {contas.length === 0 ? (
        <p class="linha-apoio">Nenhuma conta em aberto.</p>
      ) : (
        <>
          <p class="linha-apoio numero">{contas.length} {contas.length === 1 ? "conta" : "contas"} · {formatarReal(total)} no total</p>
          <div class="lista-cartoes">
            {contas.map((d) => {
              const v = textoVencimento(d, hoje);
              return (
                <div class="cartao-conta" key={d.id}>
                  <div class="conta-info">
                    <strong>{formatarReal(d.valor_centavos)}</strong> · {d.descricao}
                    <div class="ajuda">{NOME_CATEGORIA[d.categoria]}{d.fornecedor ? ` · ${d.fornecedor}` : ""}</div>
                  </div>
                  <span class={`selo ${v.classe}`}>{v.classe === "atrasada" && <CircleAlert size={13} aria-hidden />} {v.texto}</span>
                  <button type="button" class="botao contorno" onClick={() => pagar(d)}>Marcar como paga</button>
                </div>
              );
            })}
          </div>
        </>
      )}
    </section>
  );
}

function ListaDoMes({ r, aoMudar }: { r: Resposta; aoMudar: () => void }) {
  async function cancelar(d: DespesaLista) {
    if (!confirm(`Cancelar a despesa "${d.descricao}" de ${formatarReal(d.valor_centavos)}? Ela continua registrada como cancelada.`)) return;
    try {
      avisarSalvo(await enviar<Mudanca>("POST", `/api/despesas/${d.id}/cancelar`), aoMudar);
      aoMudar();
    } catch (e) {
      avisarErro(e);
    }
  }
  const validas = r.despesas.filter((d) => !d.cancelado_em);
  const total = validas.reduce((s, d) => s + d.valor_centavos, 0);
  return (
    <section class="cartao tabela-rolavel" aria-labelledby="lista-titulo">
      <div style={{ padding: "16px 16px 0" }}>
        <h2 class="titulo-cartao" id="lista-titulo">Despesas de {r.nomeMes}</h2>
        <p class="linha-apoio numero">{validas.length} {validas.length === 1 ? "lançamento" : "lançamentos"} · {formatarReal(total)}</p>
      </div>
      {r.despesas.length === 0 ? (
        <EstadoVazio icone={ReceiptText}>Nenhuma despesa neste mês.</EstadoVazio>
      ) : (
        <table class="tabela-lancamentos">
          <thead><tr><th>Data</th><th>Despesa</th><th class="direita">Valor</th></tr></thead>
          <tbody>
            {r.despesas.map((d) => (
              <tr key={d.id} class={d.cancelado_em ? "cancelado" : ""}>
                <td class="numero">{diaEMes(d.data)}</td>
                <td>
                  {d.descricao}
                  <span class="apoio">
                    {" · "}{NOME_CATEGORIA[d.categoria]}{d.fornecedor ? ` · ${d.fornecedor}` : ""}
                    {d.pecas_estoque > 0 && ` · +${d.pecas_estoque} no estoque`}
                    {d.cancelado_em ? " · cancelada" : d.pago ? "" : " · a pagar"}
                  </span>
                  {!d.cancelado_em && (
                    <div>
                      <button type="button" class="link" aria-label={`Cancelar ${d.descricao}`} onClick={() => cancelar(d)}>Cancelar</button>
                    </div>
                  )}
                </td>
                <td class="numero direita sai">− {formatarReal(d.valor_centavos)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
}

export function Despesas() {
  const [mes, setMes] = useState(mesAtualBelem());
  const { dados: meses, recarregar: recarregarMeses } = useDados<MesDisponivel[]>("/api/meses");
  const { dados, erro, recarregar } = useDados<Resposta>(`/api/despesas?mes=${mes}`);
  const atualizar = () => {
    recarregar();
    recarregarMeses();
  };
  return (
    <div class="tela-financeiro">
      <Cabecalho titulo="Despesas">{meses && <SeletorMes meses={meses} valor={mes} aoMudar={setMes} />}</Cabecalho>
      <p class="linha-apoio">Lance o que sai do caixa. Para ver o lucro do mês, abra o <a href={link("/financeiro")}>Financeiro</a>.</p>
      <NovaDespesa aoSalvar={atualizar} />
      {erro && <ErroComBotao erro={erro} aoTentar={recarregar} />}
      {!dados && !erro && <Carregando linhas={2} />}
      {dados && (
        <>
          <ContasAPagar contas={dados.contas} aoMudar={atualizar} />
          <ListaDoMes r={dados} aoMudar={atualizar} />
        </>
      )}
    </div>
  );
}
