// Estoque: quanto tem de cada tamanho, com − / + e contagem. Toda mudança vira movimento.
import { useMemo, useState } from "preact/hooks";
import { Search } from "lucide-preact";
import { useDados } from "../usarDados";
import { link } from "../navegacao";
import { AvisoSite } from "../componentes/AvisoSite";
import { Cabecalho, Carregando, ErroComBotao, FotoProduto } from "../componentes/Comuns";
import { ControleEstoque } from "../componentes/ControleEstoque";
import { EstadoVazio } from "../componentes/EstadoVazio";
import { formatarReal } from "../../compartilhado/dinheiro";
import { situacaoProduto, type ProdutoResumo, type SituacaoEstoque } from "../../compartilhado/produtos";

type Filtro = "todos" | SituacaoEstoque;

const FILTROS: { valor: Filtro; texto: string }[] = [
  { valor: "todos", texto: "Todos" },
  { valor: "acabando", texto: "Acabando" },
  { valor: "esgotado", texto: "Esgotados" },
  { valor: "sem_contagem", texto: "Sem contagem" },
];

const ROTULO: Record<SituacaoEstoque, string> = {
  sem_contagem: "Sem contagem",
  esgotado: "Esgotado",
  acabando: "Acabando",
  ok: "Em estoque",
};

const plural = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`;

function Resumo({ produtos }: { produtos: ProdutoResumo[] }) {
  let pecas = 0;
  let varejo = 0;
  let custo = 0;
  let semCusto = 0;
  for (const p of produtos) {
    const contadas = p.variacoes.reduce((s, v) => s + Math.max(0, v.estoque ?? 0), 0);
    pecas += contadas;
    varejo += contadas * p.preco_centavos;
    if (contadas > 0) {
      if (p.custo_centavos === null) semCusto++;
      else custo += contadas * p.custo_centavos;
    }
  }
  const situacoes = produtos.map((p) => situacaoProduto(p.variacoes));
  const acabando = situacoes.filter((s) => s === "acabando").length;
  const esgotados = situacoes.filter((s) => s === "esgotado").length;
  const semContagem = situacoes.filter((s) => s === "sem_contagem").length;

  return (
    <section class="destaque" aria-label="Resumo do estoque">
      <span class="rotulo">Resumo do estoque</span>
      <p>
        {plural(pecas, "peça", "peças")} em estoque, valendo {formatarReal(varejo)} no preço de varejo
        {custo > 0 && ` e ${formatarReal(custo)} a custo`}. {plural(acabando, "produto acabando", "produtos acabando")},{" "}
        {plural(esgotados, "esgotado", "esgotados")} e {plural(semContagem, "ainda sem quantidade", "ainda sem quantidade")}.
      </p>
      {semCusto > 0 && <span class="rodape-destaque">{plural(semCusto, "produto com peças está", "produtos com peças estão")} sem custo de compra: o valor a custo fica incompleto.</span>}
      <span class="s" aria-hidden="true">S</span>
    </section>
  );
}

export function Estoque() {
  const { dados, erro, recarregar } = useDados<ProdutoResumo[]>("/api/produtos");
  const [filtro, setFiltro] = useState<Filtro>("todos");
  const [busca, setBusca] = useState("");

  const ativos = useMemo(() => (dados ?? []).filter((p) => p.ativo === 1), [dados]);
  const visiveis = useMemo(() => {
    const termo = busca.trim().toLowerCase();
    return ativos.filter(
      (p) =>
        (filtro === "todos" || situacaoProduto(p.variacoes) === filtro) &&
        (!termo || p.nome.toLowerCase().includes(termo) || p.categoria.toLowerCase().includes(termo)),
    );
  }, [ativos, filtro, busca]);

  return (
    <>
      <Cabecalho titulo="Estoque" />
      <AvisoSite />
      {erro && <ErroComBotao erro={erro} aoTentar={recarregar} />}
      {!dados && !erro && <Carregando />}
      {dados && (
        <>
          <Resumo produtos={ativos} />
          <div class="barra-filtros">
            <label class="campo-busca">
              <Search size={18} aria-hidden />
              <span class="so-leitor">Buscar produto</span>
              <input type="search" placeholder="Buscar produto ou categoria" value={busca} onInput={(e) => setBusca((e.target as HTMLInputElement).value)} />
            </label>
            <div class="atalhos" role="group" aria-label="Filtrar por situação">
              {FILTROS.map((f) => (
                <button key={f.valor} type="button" class={filtro === f.valor ? "principal" : undefined} aria-pressed={filtro === f.valor} onClick={() => setFiltro(f.valor)}>
                  {f.texto}
                </button>
              ))}
            </div>
          </div>

          {visiveis.length === 0 ? (
            <div class="cartao">
              <EstadoVazio icone={Search}>Nenhum produto com esse filtro.</EstadoVazio>
            </div>
          ) : (
            <div class="lista-cartoes">
              {visiveis.map((p) => {
                const situacao = situacaoProduto(p.variacoes);
                return (
                  <article key={p.id} class="cartao cartao-estoque" aria-labelledby={`est-${p.id}`}>
                    <a class="cabeca-produto" href={link(`/produtos/${p.id}`)}>
                      <FotoProduto arquivo={p.foto} nome={p.nome} />
                      <span class="info">
                        <b id={`est-${p.id}`}>{p.nome}</b>
                        <span class="apoio">{p.categoria} · {formatarReal(p.preco_centavos)}</span>
                      </span>
                      <span class={`selo ${situacao}`}>{ROTULO[situacao]}</span>
                    </a>
                    <div class="variacoes">
                      {p.variacoes.map((v) => (
                        <ControleEstoque key={v.id} variacao={v} produto={p.nome} aoMudar={recarregar} />
                      ))}
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </>
      )}
    </>
  );
}
