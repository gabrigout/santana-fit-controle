// Mapa de vendas: os bairros atendidos, pintados pela faixa de frete, com o tamanho do ponto
// mostrando os pedidos entregues no mês. Só por bairro (LGPD): nada de cliente aqui.
import { useMemo, useState } from "preact/hooks";
import { Map as IconeMapa } from "lucide-preact";
import { useDados } from "../usarDados";
import { Cabecalho, Carregando, ErroComBotao, Escolhas, SeletorMes } from "../componentes/Comuns";
import { EstadoVazio } from "../componentes/EstadoVazio";
import { useLargura, VerEmTabela } from "../componentes/Graficos";
import { formatarReal } from "../../compartilhado/dinheiro";
import { mesAtualBelem } from "../../compartilhado/datas";
import { encaixar, faixaDoFrete, NOME_FAIXA, raioDoPonto, type FaixaFrete } from "../../compartilhado/mapa";
import type { MesDisponivel } from "../../compartilhado/tipos";

interface Bairro {
  id: number;
  nome: string;
  regiao: string;
  lat: number;
  lon: number;
  km: number | null;
  frete_centavos: number | null;
  pedidos: number;
  total: number;
}
interface Dados {
  mes: string;
  nomeMes: string;
  loja: { nome: string; lat: number; lon: number } | null;
  bairros: Bairro[];
  totais: { pedidos: number; bairros_com_venda: number };
}

const FAIXAS: FaixaFrete[] = [1, 2, 3, 4, "combinar"];
const plural = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`;
const textoFrete = (c: number | null) => (c === null ? "frete a combinar" : c === 0 ? "frete grátis" : `frete ${formatarReal(c)}`);

export function Mapa() {
  const [mes, setMes] = useState(mesAtualBelem());
  const [regiao, setRegiao] = useState("todas");
  const [escolhido, setEscolhido] = useState<number | null>(null);
  const { dados: meses } = useDados<MesDisponivel[]>("/api/meses");
  const { dados, erro, recarregar } = useDados<Dados>(`/api/mapa?mes=${mes}`);
  const regioes = useMemo(() => [...new Set((dados?.bairros ?? []).map((b) => b.regiao))], [dados]);

  return (
    <div class="tela-mapa">
      <Cabecalho titulo="Mapa de vendas">{meses && <SeletorMes meses={meses} valor={mes} aoMudar={(m) => { setMes(m); setEscolhido(null); }} />}</Cabecalho>
      {erro && <ErroComBotao erro={erro} aoTentar={recarregar} />}
      {!dados && !erro && <Carregando linhas={3} />}
      {dados && (
        <>
          <p class="linha-apoio">
            {dados.totais.pedidos === 0
              ? `Nenhuma entrega em ${dados.nomeMes} ainda. O mapa mostra a tabela de frete e passa a mostrar as vendas quando elas entrarem.`
              : `${plural(dados.totais.pedidos, "entrega", "entregas")} em ${plural(dados.totais.bairros_com_venda, "bairro", "bairros")} em ${dados.nomeMes}. Retiradas e vendas na loja não entram.`}
          </p>
          <Escolhas
            rotulo="Região"
            opcoes={[{ valor: "todas", texto: "Todas" }, ...regioes.map((r) => ({ valor: r, texto: r }))]}
            valor={regiao}
            aoMudar={(r) => { setRegiao(r); setEscolhido(null); }}
          />
          <section class="cartao secao-site" aria-label="Mapa dos bairros">
            <Legenda />
            <Desenho dados={dados} regiao={regiao} escolhido={escolhido} aoEscolher={setEscolhido} />
            <Detalhe bairro={dados.bairros.find((b) => b.id === escolhido) ?? null} />
          </section>
          <section class="cartao secao-site">
            <VerEmTabela>
              <table class="tabela-mapa">
                <thead>
                  <tr><th scope="col">Bairro</th><th scope="col">Região</th><th scope="col" class="num">Frete</th><th scope="col" class="num">Pedidos</th><th scope="col" class="num">Vendido</th></tr>
                </thead>
                <tbody>
                  {[...dados.bairros]
                    .filter((b) => regiao === "todas" || b.regiao === regiao)
                    .sort((a, b) => b.pedidos - a.pedidos || a.nome.localeCompare(b.nome, "pt-BR"))
                    .map((b) => (
                      <tr key={b.id}>
                        <th scope="row">{b.nome}</th>
                        <td>{b.regiao}</td>
                        <td class="num">{b.frete_centavos === null ? "a combinar" : formatarReal(b.frete_centavos)}</td>
                        <td class="num">{b.pedidos}</td>
                        <td class="num">{b.total ? formatarReal(b.total) : "—"}</td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </VerEmTabela>
          </section>
        </>
      )}
    </div>
  );
}

function Legenda() {
  return (
    <div class="legenda-mapa">
      <ul class="legenda" aria-label="Faixas de frete">
        {FAIXAS.map((f) => (
          <li key={f}>
            <span class={`amostra-mapa m-f${f}`} aria-hidden="true" />
            {NOME_FAIXA[f]}
          </li>
        ))}
      </ul>
      <span class="apoio">Cor: frete do bairro · tamanho: pedidos entregues no mês</span>
    </div>
  );
}

function Desenho({ dados, regiao, escolhido, aoEscolher }: { dados: Dados; regiao: string; escolhido: number | null; aoEscolher: (id: number | null) => void }) {
  const { ref, largura } = useLargura<HTMLDivElement>();
  const visiveis = dados.bairros.filter((b) => regiao === "todas" || b.regiao === regiao);
  const mostraLoja = !!dados.loja && (regiao === "todas" || regiao === "Belém");
  const pontos = [...visiveis, ...(mostraLoja && dados.loja ? [dados.loja] : [])];
  const L = Math.max(largura, 280);
  const e = useMemo(() => encaixar(pontos, L), [pontos.length, regiao, L, dados]); // eslint-disable-line react-hooks/exhaustive-deps
  // Os maiores primeiro, para os pequenos ficarem por cima e poderem ser tocados.
  const ordem = [...visiveis].sort((a, b) => raioDoPonto(b.pedidos) - raioDoPonto(a.pedidos));
  const topo = new Set([...visiveis].filter((b) => b.pedidos > 0).sort((a, b) => b.pedidos - a.pedidos).slice(0, 2).map((b) => b.id));
  const loja = mostraLoja && dados.loja ? e.posicao(dados.loja) : null;

  if (visiveis.length === 0) return <EstadoVazio icone={IconeMapa}>Nenhum bairro nesta região.</EstadoVazio>;
  return (
    <div ref={ref} class="mapa-caixa">
      {largura > 0 && (
        <svg viewBox={`0 0 ${e.largura} ${e.altura}`} width={e.largura} height={e.altura} role="group" aria-label="Bairros atendidos, pintados pela faixa de frete" onClick={(ev) => { if (ev.target === ev.currentTarget) aoEscolher(null); }}>
          {ordem.map((b) => {
            const { x, y } = e.posicao(b);
            const r = raioDoPonto(b.pedidos);
            const f = faixaDoFrete(b.frete_centavos);
            const ativo = b.id === escolhido;
            const rotulo = `${b.nome}, ${b.regiao}: ${textoFrete(b.frete_centavos)}, ${plural(b.pedidos, "pedido", "pedidos")}`;
            return (
              <g
                key={b.id}
                class={`mapa-bairro${ativo ? " ativo" : ""}`}
                tabIndex={0}
                role="button"
                aria-pressed={ativo}
                aria-label={rotulo}
                onClick={() => aoEscolher(ativo ? null : b.id)}
                onKeyDown={(ev) => { if (ev.key === "Enter" || ev.key === " ") { ev.preventDefault(); aoEscolher(ativo ? null : b.id); } }}
              >
                <circle class="alvo" cx={x} cy={y} r={Math.max(r, 14)} />
                <circle class={`ponto m-f${f}`} cx={x} cy={y} r={r} />
              </g>
            );
          })}
          {/* Rótulos e loja por cima de todos os pontos, para nada ficar escondido. */}
          {ordem
            .filter((b) => b.id === escolhido || topo.has(b.id))
            .map((b) => {
              const { x, y } = e.posicao(b);
              const nome = b.nome;
              const meia = nome.length * 3.4 + 6;
              return (
                <text key={`r${b.id}`} class="mapa-rotulo" x={Math.min(Math.max(x, meia), e.largura - meia)} y={y - raioDoPonto(b.pedidos) - 6} text-anchor="middle">{nome}</text>
              );
            })}
          {loja && (
            <g aria-label="Loja" class="mapa-loja">
              <rect x={loja.x - 6} y={loja.y - 6} width="12" height="12" transform={`rotate(45 ${loja.x} ${loja.y})`} />
              <text x={loja.x} y={loja.y + 22} text-anchor="middle">Loja</text>
            </g>
          )}
        </svg>
      )}
    </div>
  );
}

function Detalhe({ bairro }: { bairro: Bairro | null }) {
  if (!bairro) return <p class="linha-apoio">Toque num ponto para ver o bairro.</p>;
  return (
    <div class="detalhe-mapa" role="status">
      <strong>{bairro.nome}</strong>
      <span class="apoio">
        {bairro.regiao}
        {bairro.km !== null ? ` · ${String(bairro.km).replace(".", ",")} km da loja` : ""} · {textoFrete(bairro.frete_centavos)}
      </span>
      <span>{bairro.pedidos === 0 ? "Nenhuma entrega neste mês." : `${plural(bairro.pedidos, "entrega", "entregas")} · ${formatarReal(bairro.total)}`}</span>
    </div>
  );
}
