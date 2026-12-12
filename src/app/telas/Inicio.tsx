// Início: o mês da loja num relance (layout do protótipo "Painel Santana Fit").
import { useCallback, useEffect, useState } from "preact/hooks";
import {
  Banknote, Boxes, ChartColumn, CircleAlert, ChevronDown, Clock, CreditCard, Package, ReceiptText, RefreshCw,
  ShoppingBag, Truck,
} from "lucide-preact";
import { buscar, FalhaApi } from "../api";
import { link } from "../navegacao";
import { CartaoCarregando, CartaoNumero } from "../componentes/CartaoNumero";
import { EstadoVazio } from "../componentes/EstadoVazio";
import { CartaoPedido } from "../componentes/CartaoPedido";
import { useDados } from "../usarDados";
import type { PedidoResumo } from "../../compartilhado/pedidos";
import { formatarReal } from "../../compartilhado/dinheiro";
import { nomeCurtoDoMes } from "../../compartilhado/datas";
import type { Resumo } from "../../compartilhado/resumo";
import type { MesDisponivel } from "../../compartilhado/tipos";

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

function SeletorMes({ meses, valor, aoMudar }: { meses: MesDisponivel[]; valor: string; aoMudar: (m: string) => void }) {
  return (
    <label class="seletor-mes">
      <span class="so-leitor">Mês</span>
      <select value={valor} onChange={(e) => aoMudar((e.target as HTMLSelectElement).value)}>
        {meses.map((m) => (
          <option key={m.mes} value={m.mes}>
            {m.nome.charAt(0).toUpperCase() + m.nome.slice(1)}
          </option>
        ))}
      </select>
      <ChevronDown size={18} aria-hidden />
    </label>
  );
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
        apoio="pagamentos confirmados"
        comparacao={cmp(a.recebidoCentavos, b.recebidoCentavos)}
      />
      <CartaoNumero
        id="a-receber"
        titulo="A receber"
        valor={formatarReal(a.aReceberCentavos)}
        apoio={a.pedidosSemPagamento > 0 ? plural(a.pedidosSemPagamento, "pedido sem pagamento", "pedidos sem pagamento") : "tudo recebido"}
        situacao={a.aReceberCentavos > 0 ? "atencao" : null}
        extra={
          a.aReceberCentavos > 0 && (
            <span class="situacao atencao">
              <Clock size={14} aria-hidden /> cobrar
            </span>
          )
        }
      />
      <CartaoNumero
        id="despesas"
        titulo="Despesas"
        valor={formatarReal(a.despesasCentavos)}
        apoio={plural(a.lancamentosDespesa, "lançamento", "lançamentos")}
        comparacao={cmp(a.despesasCentavos, b.despesasCentavos, false)}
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

function Secoes({ resumo }: { resumo: Resumo }) {
  const temVendas = resumo.atual.pedidos > 0;
  return (
    <div class="secoes">
      <section id="pedidos-andamento" class="cartao larga" aria-labelledby="pedidos-andamento-titulo">
        <div class="titulo-secao">
          <h2 id="pedidos-andamento-titulo">Pedidos em andamento</h2>
        </div>
        <PedidosEmAndamento />
      </section>

      <section id="vendas-por-dia" class="cartao larga" aria-labelledby="vendas-por-dia-titulo">
        <div class="titulo-secao">
          <h2 id="vendas-por-dia-titulo">Vendas e despesas por dia</h2>
        </div>
        <EstadoVazio icone={ChartColumn}>
          {temVendas ? "O gráfico do mês chega na fase F3." : "Nenhuma venda neste mês ainda."}
        </EstadoVazio>
      </section>

      <section id="mais-vendidos" class="cartao" aria-labelledby="mais-vendidos-titulo">
        <div class="titulo-secao">
          <h2 id="mais-vendidos-titulo">Mais vendidos</h2>
        </div>
        <EstadoVazio icone={Boxes}>
          {temVendas ? "O ranking dos 6 mais vendidos chega na fase F3." : "Nenhuma venda neste mês ainda."}
        </EstadoVazio>
      </section>

      <section id="como-pagaram" class="cartao" aria-labelledby="como-pagaram-titulo">
        <div class="titulo-secao">
          <h2 id="como-pagaram-titulo">Como as clientes pagaram</h2>
        </div>
        <EstadoVazio icone={CreditCard}>
          {temVendas ? "Pix, dinheiro e cartão lado a lado chegam na fase F3." : "Nenhuma venda neste mês ainda."}
        </EstadoVazio>
      </section>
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
