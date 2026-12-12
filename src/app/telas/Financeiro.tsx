// Financeiro do mês: lucro bruto, lucro do mês, caixa, despesas por categoria,
// formas de pagamento e as taxas da maquininha.
import { useEffect, useState } from "preact/hooks";
import { CircleAlert, Wallet } from "lucide-preact";
import { enviar, FalhaApi } from "../api";
import { avisarErro, avisarSalvo } from "../avisos";
import { useDados } from "../usarDados";
import { link } from "../navegacao";
import { Cabecalho, Carregando, ErroComBotao, SeletorMes } from "../componentes/Comuns";
import { CartaoNumero } from "../componentes/CartaoNumero";
import { EstadoVazio } from "../componentes/EstadoVazio";
import { BarrasDeitadas, VendasDespesasPorDia } from "../componentes/Graficos";
import { formatarReal } from "../../compartilhado/dinheiro";
import { mesAtualBelem, nomeCurtoDoMes } from "../../compartilhado/datas";
import {
  CATEGORIAS_DESPESA, METODOS, NOME_CATEGORIA, pontosParaPercentual, taxasFaltando,
  type Demonstrativo, type Financeiro as DadosFinanceiro, type TaxasPagamento,
} from "../../compartilhado/financeiro";
import { NOME_PAGAMENTO } from "../../compartilhado/venda";
import type { Mudanca } from "../../compartilhado/produtos";
import type { MesDisponivel } from "../../compartilhado/tipos";

const pct = (x: number | null) => (x === null ? "—" : `${Math.round(x * 100)}%`);
const plural = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`;

function Avisos({ f }: { f: DadosFinanceiro }) {
  const faltando = taxasFaltando(f.taxas);
  const a = f.atual;
  return (
    <>
      {faltando.length > 0 && (
        <a class="aviso atencao" href="#taxas">
          <CircleAlert size={20} aria-hidden />
          <span>Falta informar a taxa da maquininha de {faltando.map((m) => NOME_PAGAMENTO[m]).join(", ")}. Sem ela, o lucro aparece maior do que é.</span>
        </a>
      )}
      {a.pecasSemCusto > 0 && (
        <a class="aviso atencao" href={link("/produtos")}>
          <CircleAlert size={20} aria-hidden />
          <span>{plural(a.pecasSemCusto, "peça vendida está", "peças vendidas estão")} sem custo informado: o lucro bruto aparece maior. Informe o custo em Produtos.</span>
        </a>
      )}
      {a.entregasSemCusto > 0 && (
        <a class="aviso atencao" href={link("/entregas")}>
          <CircleAlert size={20} aria-hidden />
          <span>{plural(a.entregasSemCusto, "entrega está", "entregas estão")} sem o valor pago ao motoboy. Anote em Entregas.</span>
        </a>
      )}
    </>
  );
}

function Linha({ nome, a, b, menos, classe }: { nome: string; a: number; b: number; menos?: boolean; classe?: string }) {
  const v = (x: number) => (menos ? `− ${formatarReal(x)}` : formatarReal(x));
  return (
    <tr class={classe}>
      <td>{nome}</td>
      <td class={`direita${menos ? " menos" : ""}`}>{v(a)}</td>
      <td class={`direita${menos ? " menos" : ""}`}>{v(b)}</td>
    </tr>
  );
}

function TabelaDoMes({ a, b, nomeAnterior }: { a: Demonstrativo; b: Demonstrativo; nomeAnterior: string }) {
  return (
    <section class="cartao tabela-rolavel" aria-labelledby="dre-titulo">
      <div style={{ padding: "16px 16px 0" }}>
        <h2 class="titulo-cartao" id="dre-titulo">O mês, linha a linha</h2>
      </div>
      <table class="demonstrativo">
        <thead><tr><th>Conta</th><th class="direita">Este mês</th><th class="direita">{nomeAnterior}</th></tr></thead>
        <tbody>
          <Linha nome="Vendas" a={a.vendasCentavos} b={b.vendasCentavos} />
          <Linha nome="Custo das peças vendidas" a={a.custoPecasCentavos} b={b.custoPecasCentavos} menos />
          <Linha nome="Taxas da maquininha" a={a.taxasCentavos} b={b.taxasCentavos} menos />
          <Linha nome="Motoboy das entregas" a={a.motoboyCentavos} b={b.motoboyCentavos} menos />
          <Linha nome="Lucro bruto" a={a.lucroBrutoCentavos} b={b.lucroBrutoCentavos} classe="subtotal" />
          <Linha nome="Despesas da loja" a={a.despesasLojaCentavos} b={b.despesasLojaCentavos} menos />
          <Linha nome="Lucro do mês" a={a.lucroCentavos} b={b.lucroCentavos} classe="total" />
          <Linha nome="Compras de mercadoria (viram estoque, fora do lucro)" a={a.comprasMercadoriaCentavos} b={b.comprasMercadoriaCentavos} classe="fora" />
        </tbody>
      </table>
      <table class="demonstrativo" style={{ marginTop: 12 }}>
        <thead><tr><th>Caixa</th><th class="direita">Este mês</th><th class="direita">{nomeAnterior}</th></tr></thead>
        <tbody>
          <Linha nome="Recebido das vendas" a={a.recebidoCentavos} b={b.recebidoCentavos} />
          <Linha nome="Despesas pagas (com mercadoria)" a={a.despesasPagasCentavos} b={b.despesasPagasCentavos} menos />
          <Linha nome="Sobrou no caixa" a={a.caixaCentavos} b={b.caixaCentavos} classe="total" />
        </tbody>
      </table>
    </section>
  );
}

function Taxas({ taxas, aoSalvar }: { taxas: TaxasPagamento; aoSalvar: () => void }) {
  const paraTexto = (bp: number | null) => (bp === null ? "" : (bp / 100).toLocaleString("pt-BR", { maximumFractionDigits: 2 }));
  const [f, setF] = useState<Record<string, string>>({});
  useEffect(() => setF(Object.fromEntries(METODOS.map((m) => [m, paraTexto(taxas[m])]))), [taxas]);

  async function salvar(e: Event) {
    e.preventDefault();
    const corpo: Record<string, number | null> = {};
    for (const m of METODOS) {
      const t = (f[m] ?? "").trim().replace(",", ".");
      if (t === "") corpo[m] = null;
      else if (!/^\d+(\.\d{1,2})?$/.test(t)) return avisarErro(new FalhaApi(`Taxa de ${NOME_PAGAMENTO[m]} inválida. Use, por exemplo, 4,5.`));
      else corpo[m] = Math.round(Number(t) * 100);
    }
    try {
      avisarSalvo(await enviar<Mudanca>("PUT", "/api/financeiro/taxas", corpo), aoSalvar);
      aoSalvar();
    } catch (erro) {
      avisarErro(erro);
    }
  }

  return (
    <form id="taxas" class="cartao formulario grade-campos" onSubmit={salvar}>
      <h2 class="titulo-cartao">Taxas da maquininha</h2>
      <p class="ajuda">
        Quanto a loja paga à InfinitePay ou à maquininha em cada forma de pagamento. Cada venda guarda a taxa do dia:
        mudar aqui vale só para as próximas. Deixe em branco a taxa que você ainda não sabe.
      </p>
      <div class="taxas-campos">
        {METODOS.map((m) => (
          <div class="campo" key={m}>
            <label for={`t-${m}`}>{NOME_PAGAMENTO[m]}</label>
            <span class="campo-sufixo">
              <input id={`t-${m}`} inputMode="decimal" placeholder="não informada" value={f[m] ?? ""} onInput={(e) => setF({ ...f, [m]: (e.target as HTMLInputElement).value })} />
              %
            </span>
          </div>
        ))}
      </div>
      <div class="barra-salvar"><button type="submit" class="botao">Salvar taxas</button></div>
    </form>
  );
}

export function Financeiro() {
  const [mes, setMes] = useState(mesAtualBelem());
  const { dados: meses } = useDados<MesDisponivel[]>("/api/meses");
  const { dados: f, erro, recarregar } = useDados<DadosFinanceiro>(`/api/financeiro?mes=${mes}`);
  const nomeAnterior = f ? nomeCurtoDoMes(f.mesAnterior) : "";
  const cmp = (atual: number, anterior: number, subirEhBom = true) => ({ atual, anterior, nomeAnterior, subirEhBom });
  const despesasCat = f
    ? CATEGORIAS_DESPESA.filter((c) => (f.atual.despesasPorCategoria[c] ?? 0) > 0)
        .map((c) => ({ chave: c, rotulo: NOME_CATEGORIA[c], valor: f.atual.despesasPorCategoria[c]!, textoValor: formatarReal(f.atual.despesasPorCategoria[c]!) }))
        .sort((x, y) => y.valor - x.valor)
    : [];

  return (
    <div class="tela-financeiro">
      <Cabecalho titulo="Financeiro">{meses && <SeletorMes meses={meses} valor={mes} aoMudar={setMes} />}</Cabecalho>
      {erro && <ErroComBotao erro={erro} aoTentar={recarregar} />}
      {!f && !erro && <Carregando linhas={3} />}
      {f && (
        <>
          <Avisos f={f} />
          <div class="grade-numeros">
            <CartaoNumero id="lucro-bruto" titulo="Lucro bruto" valor={formatarReal(f.atual.lucroBrutoCentavos)}
              apoio={`margem ${pct(f.atual.margemBruta)} · vendas − custo − taxas − motoboy`}
              situacao={f.atual.lucroBrutoCentavos < 0 ? "problema" : null} comparacao={cmp(f.atual.lucroBrutoCentavos, f.anterior.lucroBrutoCentavos)} />
            <CartaoNumero id="lucro-mes" titulo="Lucro do mês" valor={formatarReal(f.atual.lucroCentavos)}
              apoio="lucro bruto − despesas da loja"
              situacao={f.atual.lucroCentavos > 0 ? "bom" : f.atual.lucroCentavos < 0 ? "problema" : null} comparacao={cmp(f.atual.lucroCentavos, f.anterior.lucroCentavos)} />
            <CartaoNumero id="caixa" titulo="Sobrou no caixa" valor={formatarReal(f.atual.caixaCentavos)}
              apoio="recebido − despesas pagas" comparacao={cmp(f.atual.caixaCentavos, f.anterior.caixaCentavos)} />
            <CartaoNumero id="taxas-pagas" titulo="Taxas pagas" valor={formatarReal(f.atual.taxasCentavos)}
              apoio={f.atual.vendasCentavos ? `${pct(f.atual.taxasCentavos / f.atual.vendasCentavos)} das vendas` : "sem vendas"}
              comparacao={cmp(f.atual.taxasCentavos, f.anterior.taxasCentavos, false)} />
            <CartaoNumero id="contas" titulo="Contas a pagar" valor={formatarReal(f.contasAPagar.total_centavos)}
              apoio={f.contasAPagar.quantidade ? `${plural(f.contasAPagar.quantidade, "conta", "contas")} de todos os meses` : "nenhuma em aberto"}
              situacao={f.contasAPagar.atrasadas > 0 ? "problema" : f.contasAPagar.quantidade ? "atencao" : null}
              extra={f.contasAPagar.atrasadas > 0 && <a class="situacao problema" href={link("/despesas")}><CircleAlert size={14} aria-hidden /> {plural(f.contasAPagar.atrasadas, "atrasada", "atrasadas")}</a>} />
            <CartaoNumero id="compras" titulo="Compras de mercadoria" valor={formatarReal(f.atual.comprasMercadoriaCentavos)}
              apoio="viram estoque; o custo entra quando a peça vende" comparacao={cmp(f.atual.comprasMercadoriaCentavos, f.anterior.comprasMercadoriaCentavos, false)} />
          </div>

          <section class="cartao" aria-labelledby="dia-titulo">
            <h2 class="titulo-cartao" id="dia-titulo">Vendas e despesas por dia</h2>
            {f.porDia.some((d) => d.vendasCentavos || d.despesasCentavos)
              ? <VendasDespesasPorDia dias={f.porDia} />
              : <EstadoVazio icone={Wallet}>Nenhum movimento neste mês.</EstadoVazio>}
          </section>

          <TabelaDoMes a={f.atual} b={f.anterior} nomeAnterior={nomeAnterior} />

          <div class="secoes">
            <section class="cartao" aria-labelledby="cat-titulo">
              <h2 class="titulo-cartao" id="cat-titulo">Despesas por categoria</h2>
              {despesasCat.length
                ? <BarrasDeitadas itens={despesasCat} cor="var(--serie-despesas)" rotuloTabela="Categoria" rotuloValor="Valor" />
                : <p class="linha-apoio">Nenhuma despesa neste mês. <a href={link("/despesas")}>Lançar despesa</a></p>}
            </section>
            <section class="cartao tabela-rolavel" aria-labelledby="pag-titulo">
              <div style={{ padding: "16px 16px 0" }}><h2 class="titulo-cartao" id="pag-titulo">Taxas por forma de pagamento</h2></div>
              <table class="demonstrativo">
                <thead><tr><th>Forma</th><th class="direita">Vendas</th><th class="direita">Taxa paga</th></tr></thead>
                <tbody>
                  {METODOS.map((m) => {
                    const p = f.porPagamento.find((x) => x.metodo === m);
                    const t = f.taxas[m];
                    return (
                      <tr key={m}>
                        <td>{NOME_PAGAMENTO[m]}<div class="ajuda">{p ? plural(p.pedidos, "pedido", "pedidos") : "nenhum pedido"}</div></td>
                        <td class="direita">{formatarReal(p?.total_centavos ?? 0)}</td>
                        <td class="direita">
                          {formatarReal(p?.taxa_centavos ?? 0)}
                          <div class="ajuda">{t === null ? <a href="#taxas">informar taxa</a> : `hoje ${pontosParaPercentual(t)}`}</div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </section>
          </div>

          <div style={{ height: 14 }} />
          <Taxas taxas={f.taxas} aoSalvar={recarregar} />
        </>
      )}
    </div>
  );
}
