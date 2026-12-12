// Início: o mês da loja num relance (layout do protótipo "Painel Santana Fit").
import { useCallback, useEffect, useState } from "preact/hooks";
import {
  Banknote, Boxes, ChartColumn, CircleAlert, Clock, CreditCard, Package, ReceiptText, RefreshCw,
  ShoppingBag, Truck,
} from "lucide-preact";
import { buscar, FalhaApi } from "../api";
import { link } from "../navegacao";
import { SeletorMes } from "../componentes/Comuns";
import { CartaoCarregando, CartaoNumero } from "../componentes/CartaoNumero";
import { EstadoVazio } from "../componentes/EstadoVazio";
import { CartaoPedido } from "../componentes/CartaoPedido";
import { useDados } from "../usarDados";
import type { PedidoResumo } from "../../compartilhado/pedidos";
import { formatarReal } from "../../compartilhado/dinheiro";
import { nomeCurtoDoMes } from "../../compartilhado/datas";
import type { Resumo } from "../../compartilhado/resumo";
import type { MesDisponivel } from "../../compartilhado/tipos";
import type { Financeiro } from "../../compartilhado/financeiro";
import { NOME_PAGAMENTO } from "../../compartilhado/venda";
import { BarrasDeitadas, VendasDespesasPorDia } from "../componentes/Graficos";

const plural = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`;

function useResumo(mes: string | null) {
  const [resumo, setResumo] = useState<Resumo | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [tentativa, setTentativa] = useState(0);

  useEffect(() => {
    let ativo = true;
    setErro(null);
    buscar<Resumo>(`/api/resumo${mes ? `?mes=${mes}` : ""}`)
      .then((r) => ativo && setResumo(r))
      .catch((e) => ativo && setErro(e instanceof FalhaApi ? e.message : "Algo deu errado. Tente de novo."));
    return () => {
      ativo = false;
    };
  }, [mes, tentativa]);

  const tentarDeNovo = useCallback(() => setTentativa((t) => t + 1), []);
  return { resumo, erro, tentarDeNovo };
}


function Numeros({ resumo }: { resumo: Resumo }) {
  const { atual: a, anterior: b, entregas } = resumo;
  const nomeAnterior = nomeCurtoDoMes(resumo.mesAnterior);
  const cmp = (atual: number, anterior: number, subirEhBom = true) => ({ atual, anterior, nomeAnterior, subirEhBom });

  return (
    <div class="grade-numeros">
      <CartaoNumero
        id="vendido"
        titulo="Vendido no mês"
        valor={formatarReal(a.vendidoCentavos)}
        apoio={`${plural(a.pedidos, "pedido", "pedidos")} · ${plural(a.pecas, "peça", "peças")} · ticket ${formatarReal(a.ticketCentavos)}`}
        comparacao={cmp(a.vendidoCentavos, b.vendidoCentavos)}
      />
      <CartaoNumero
        id="recebido"
        titulo="Recebido"
        valor={formatarReal(a.recebidoCentavos)}
        apoio={a.aReceberCentavos > 0 ? `falta receber ${formatarReal(a.aReceberCentavos)}` : "tudo recebido"}
        situacao={a.aReceberCentavos > 0 ? "atencao" : null}
        extra={
          a.pedidosSemPagamento > 0 && (
            <a class="situacao atencao" href={link("/pedidos")}>
              <Clock size={14} aria-hidden /> cobrar {plural(a.pedidosSemPagamento, "pedido", "pedidos")}
            </a>
          )
        }
        comparacao={cmp(a.recebidoCentavos, b.recebidoCentavos)}
      />
      <CartaoNumero
        id="despesas"
        titulo="Despesas"
        valor={formatarReal(a.despesasCentavos)}
        apoio={plural(a.lancamentosDespesa, "lançamento", "lançamentos")}
        comparacao={cmp(a.despesasCentavos, b.despesasCentavos, false)}
      />
      <CartaoNumero
        id="lucro-bruto"
        titulo="Lucro bruto"
        valor={formatarReal(a.lucroBrutoCentavos)}
        apoio={a.margemBruta === null ? "vendas − custo − taxas − motoboy" : `margem de ${Math.round(a.margemBruta * 100)}%`}
        situacao={a.lucroBrutoCentavos < 0 ? "problema" : null}
        extra={
          a.pecasSemCusto > 0 && (
            <a class="situacao atencao" href={link("/financeiro")}>
              <CircleAlert size={14} aria-hidden /> {plural(a.pecasSemCusto, "peça sem custo", "peças sem custo")}
            </a>
          )
        }
        comparacao={cmp(a.lucroBrutoCentavos, b.lucroBrutoCentavos)}
      />
      <CartaoNumero
        id="resultado"
        titulo="Resultado"
        valor={formatarReal(a.resultadoCentavos)}
        apoio="recebido menos despesas"
        situacao={a.resultadoCentavos > 0 ? "bom" : a.resultadoCentavos < 0 ? "problema" : null}
        extra={
          a.resultadoCentavos < 0 && (
            <span class="situacao problema">
              <CircleAlert size={14} aria-hidden /> no vermelho
            </span>
          )
        }
        comparacao={cmp(a.resultadoCentavos, b.resultadoCentavos)}
      />
      <CartaoNumero
        id="entregas-pendentes"
        titulo="Entregas pendentes"
        valor={String(entregas.total)}
        apoio={`${entregas.separar} para separar · ${entregas.caminho} a caminho`}
        situacao={entregas.total > 0 ? "atencao" : null}
        extra={
          entregas.total > 0 && (
            <span class="situacao atencao">
              <Truck size={14} aria-hidden /> de todos os meses
            </span>
          )
        }
      />
    </div>
  );
}

function PedidosEmAndamento() {
  const { dados, recarregar } = useDados<PedidoResumo[]>("/api/pedidos?situacao=andamento");
  if (!dados) return null;
  if (dados.length === 0) {
    return <EstadoVazio icone={Package}>Nenhum pedido em andamento. Os pedidos lançados aparecem aqui até serem entregues e pagos.</EstadoVazio>;
  }
  return (
    <>
      <div class="lista-cartoes">
        {dados.slice(0, 5).map((p) => <CartaoPedido key={p.id} pedido={p} aoMudar={recarregar} />)}
      </div>
      {dados.length > 5 && <p class="linha-apoio"><a href={link("/pedidos")}>Ver todos os {dados.length} pedidos em andamento</a></p>}
    </>
  );
}

function Graficos({ mes }: { mes: string }) {
  const { dados: f } = useDados<Financeiro>(`/api/financeiro?mes=${mes}`);
  const temMovimento = f?.porDia.some((d) => d.vendasCentavos || d.despesasCentavos) ?? false;
  const totalPago = f?.porPagamento.reduce((s, p) => s + p.total_centavos, 0) ?? 0;
  return (
    <>
      <section id="vendas-por-dia" class="cartao larga" aria-labelledby="vendas-por-dia-titulo">
        <div class="titulo-secao">
          <h2 id="vendas-por-dia-titulo">Vendas e despesas por dia</h2>
          <a class="link-secao" href={link("/financeiro")}>Financeiro</a>
        </div>
        {!f ? <span class="esqueleto" style={{ display: "block", height: 220 }} /> : temMovimento ? (
          <VendasDespesasPorDia dias={f.porDia} />
        ) : (
          <EstadoVazio icone={ChartColumn}>Nenhuma venda ou despesa neste mês ainda.</EstadoVazio>
        )}
      </section>

      <section id="mais-vendidos" class="cartao" aria-labelledby="mais-vendidos-titulo">
        <div class="titulo-secao">
          <h2 id="mais-vendidos-titulo">Mais vendidos</h2>
        </div>
        {f && f.maisVendidos.length > 0 ? (
          <BarrasDeitadas
            rotuloTabela="Produto"
            rotuloValor="Peças"
            itens={f.maisVendidos.map((m) => ({
              chave: m.produto_id ?? m.nome, rotulo: m.nome, valor: m.pecas,
              textoValor: plural(m.pecas, "peça", "peças"), apoio: formatarReal(m.total_centavos),
            }))}
          />
        ) : (
          f && <EstadoVazio icone={Boxes}>Nenhuma venda neste mês ainda.</EstadoVazio>
        )}
      </section>

      <section id="como-pagaram" class="cartao" aria-labelledby="como-pagaram-titulo">
        <div class="titulo-secao">
          <h2 id="como-pagaram-titulo">Como as clientes pagaram</h2>
        </div>
        {f && f.porPagamento.length > 0 ? (
          <BarrasDeitadas
            rotuloTabela="Forma de pagamento"
            rotuloValor="Parte das vendas"
            itens={f.porPagamento.map((p) => ({
              chave: p.metodo, rotulo: NOME_PAGAMENTO[p.metodo], valor: p.total_centavos,
              textoValor: `${Math.round((p.total_centavos / totalPago) * 100)}%`,
              apoio: `${formatarReal(p.total_centavos)} · ${plural(p.pedidos, "pedido", "pedidos")}${p.taxa_centavos ? ` · ${formatarReal(p.taxa_centavos)} de taxa` : ""}`,
            }))}
          />
        ) : (
          f && <EstadoVazio icone={CreditCard}>Nenhuma venda neste mês ainda.</EstadoVazio>
        )}
      </section>
    </>
  );
}

function Secoes({ resumo }: { resumo: Resumo }) {
  return (
    <div class="secoes">
      <section id="pedidos-andamento" class="cartao larga" aria-labelledby="pedidos-andamento-titulo">
        <div class="titulo-secao">
          <h2 id="pedidos-andamento-titulo">Pedidos em andamento</h2>
        </div>
        <PedidosEmAndamento />
      </section>
      <Graficos mes={resumo.mes} />
    </div>
  );
}

function AvisoLojaPausada() {
  const [pausada, setPausada] = useState(false);
  useEffect(() => {
    buscar<{ pausada: boolean }>("/api/site").then((s) => setPausada(s.pausada)).catch(() => setPausada(false));
  }, []);
  if (!pausada) return null;
  return (
    <a class="aviso problema" href={link("/site")}>
      <CircleAlert size={20} aria-hidden />
      <span>A loja está pausada no site: ninguém consegue comprar. Toque para reabrir.</span>
    </a>
  );
}

function AvisoNaoConcluidos() {
  const [qtd, setQtd] = useState(0);
  useEffect(() => {
    buscar<unknown[]>("/api/pedidos?situacao=nao_concluidos").then((l) => setQtd(l.length)).catch(() => setQtd(0));
  }, []);
  if (!qtd) return null;
  return (
    <a class="aviso atencao" href={link("/pedidos/nao-concluidos")}>
      <CircleAlert size={20} aria-hidden />
      <span>{qtd === 1 ? "1 cliente começou um pedido no site e não pagou." : `${qtd} clientes começaram um pedido no site e não pagaram.`} Toque para ver e chamar no WhatsApp.</span>
    </a>
  );
}

export function Inicio() {
  const [meses, setMeses] = useState<MesDisponivel[]>([]);
  const [mes, setMes] = useState<string | null>(null);
  const { resumo, erro, tentarDeNovo } = useResumo(mes);

  useEffect(() => {
    buscar<MesDisponivel[]>("/api/meses")
      .then(setMeses)
      .catch(() => setMeses([]));
  }, []);

  const mesMostrado = mes ?? resumo?.mes ?? meses[0]?.mes ?? "";

  return (
    <>
      <header class="cabecalho">
        <div>
          <span class="rotulo marca-pequena">Santana Fit</span>
          <h1>Controle da loja</h1>
        </div>
        {meses.length > 0 && (
          <div class="acoes">
            <SeletorMes meses={meses} valor={mesMostrado} aoMudar={setMes} />
          </div>
        )}
      </header>

      <AvisoLojaPausada />
      <AvisoNaoConcluidos />

      {erro && (
        <div class="aviso problema" role="alert">
          <CircleAlert size={20} aria-hidden />
          <span>{erro}</span>
          <button type="button" class="botao contorno" onClick={tentarDeNovo}>
            <RefreshCw size={16} aria-hidden /> Tentar de novo
          </button>
        </div>
      )}

      <section class="destaque" aria-live="polite">
        <span class="rotulo">{resumo ? `Resumo de ${resumo.nomeMes}` : "Resumo do mês"}</span>
        <p>{resumo ? resumo.frase : "Carregando os números do mês…"}</p>
        <span class="s" aria-hidden="true">S</span>
      </section>

      <nav class="atalhos" aria-label="Atalhos">
        <a class="principal" href={link("/venda")}>
          <ShoppingBag size={18} aria-hidden /> Lançar venda
        </a>
        <a href={link("/entregas")}>
          <Truck size={18} aria-hidden /> Entregas
        </a>
        <a href={link("/despesas")}>
          <ReceiptText size={18} aria-hidden /> Lançar despesa
        </a>
        <a href={link("/estoque")}>
          <Boxes size={18} aria-hidden /> Estoque
        </a>
        <a href={link("/lancamentos")}>
          <Banknote size={18} aria-hidden /> Lançamentos do mês
        </a>
      </nav>

      <div class="titulo-secao">
        <h2>Números do mês</h2>
      </div>
      {resumo ? (
        <>
          <Numeros resumo={resumo} />
          <Secoes resumo={resumo} />
        </>
      ) : (
        <div class="grade-numeros">
          {Array.from({ length: 6 }, (_, i) => (
            <CartaoCarregando key={i} />
          ))}
        </div>
      )}
    </>
  );
}
