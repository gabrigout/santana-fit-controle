// Produtos: o catálogo do site. Criar, editar e desativar (nunca apagar).
import { useMemo, useState } from "preact/hooks";
import { ChevronRight, Plus, Search, Star } from "lucide-preact";
import { useDados } from "../usarDados";
import { link } from "../navegacao";
import { AvisoSite } from "../componentes/AvisoSite";
import { Cabecalho, Carregando, ErroComBotao, FotoProduto } from "../componentes/Comuns";
import { EstadoVazio } from "../componentes/EstadoVazio";
import { formatarReal } from "../../compartilhado/dinheiro";
import { totalEstoque, type Categoria, type ProdutoResumo } from "../../compartilhado/produtos";

export function Produtos() {
  const { dados, erro, recarregar } = useDados<ProdutoResumo[]>("/api/produtos");
  const { dados: categorias } = useDados<Categoria[]>("/api/categorias");
  const [busca, setBusca] = useState("");
  const [categoria, setCategoria] = useState("");
  const [mostrarInativos, setMostrarInativos] = useState(false);

  const visiveis = useMemo(() => {
    const termo = busca.trim().toLowerCase();
    return (dados ?? []).filter(
      (p) =>
        (mostrarInativos || p.ativo === 1) &&
        (!categoria || p.categoria === categoria) &&
        (!termo || p.nome.toLowerCase().includes(termo)),
    );
  }, [dados, busca, categoria, mostrarInativos]);
  const inativos = (dados ?? []).filter((p) => p.ativo === 0).length;
  const destaques = (dados ?? []).filter((p) => p.ativo === 1 && p.destaque === 1).length;

  return (
    <>
      <Cabecalho titulo="Produtos">
        <a class="botao" href={link("/produtos/novo")}>
          <Plus size={18} aria-hidden /> Novo produto
        </a>
      </Cabecalho>
      <AvisoSite />
      {erro && <ErroComBotao erro={erro} aoTentar={recarregar} />}
      {!dados && !erro && <Carregando />}
      {dados && (
        <>
          <div class="barra-filtros">
            <label class="campo-busca">
              <Search size={18} aria-hidden />
              <span class="so-leitor">Buscar produto</span>
              <input type="search" placeholder="Buscar pelo nome" value={busca} onInput={(e) => setBusca((e.target as HTMLInputElement).value)} />
            </label>
            <div class="atalhos" role="group" aria-label="Filtrar por categoria">
              <button type="button" class={categoria === "" ? "principal" : undefined} aria-pressed={categoria === ""} onClick={() => setCategoria("")}>
                Todas
              </button>
              {(categorias ?? []).filter((c) => c.ativa === 1).map((c) => (
                <button key={c.id} type="button" class={categoria === c.nome ? "principal" : undefined} aria-pressed={categoria === c.nome} onClick={() => setCategoria(c.nome)}>
                  {c.nome}
                </button>
              ))}
            </div>
          </div>

          <p class="linha-apoio">
            {visiveis.length} {visiveis.length === 1 ? "produto" : "produtos"}
            {destaques > 3 && ` · ${destaques} em destaque: o site mostra só os 3 primeiros na página inicial`}
            {inativos > 0 && (
              <>
                {" · "}
                <button type="button" class="link" onClick={() => setMostrarInativos(!mostrarInativos)}>
                  {mostrarInativos ? "esconder" : "mostrar"} {inativos} fora do site
                </button>
              </>
            )}
          </p>

          {visiveis.length === 0 ? (
            <div class="cartao">
              <EstadoVazio icone={Search}>Nenhum produto encontrado.</EstadoVazio>
            </div>
          ) : (
            <ul class="lista-cartoes lista-produtos">
              {visiveis.map((p) => {
                const total = totalEstoque(p.variacoes);
                const noSite = p.ativo === 1 && p.foto !== null;
                return (
                  <li key={p.id}>
                    <a class={`cartao linha-produto${p.ativo ? "" : " inativo"}`} href={link(`/produtos/${p.id}`)}>
                      <FotoProduto arquivo={p.foto} nome={p.nome} />
                      <span class="info">
                        <b>
                          {p.nome}
                          {p.destaque === 1 && <Star size={14} class="estrela" aria-label="em destaque" />}
                        </b>
                        <span class="apoio numero">
                          {formatarReal(p.preco_centavos)}
                          {p.atacado_centavos !== null && ` · atacado ${formatarReal(p.atacado_centavos)}`}
                        </span>
                        <span class="apoio">
                          {p.categoria} · {total === null ? "estoque não contado" : `${total} ${total === 1 ? "peça" : "peças"}`}
                        </span>
                      </span>
                      <span class={`selo ${noSite ? "ok" : "sem_contagem"}`}>{p.ativo === 0 ? "Fora do site" : p.foto ? "No site" : "Sem foto"}</span>
                      <ChevronRight size={18} aria-hidden class="seta" />
                    </a>
                  </li>
                );
              })}
            </ul>
          )}
        </>
      )}
    </>
  );
}
