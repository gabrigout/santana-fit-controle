// Um produto: dados do site, tamanhos com estoque, fotos e histórico. Também cria produto novo.
import { useEffect, useState } from "preact/hooks";
import { ArrowLeft, Eye, EyeOff, History, ImageOff, Plus, X } from "lucide-preact";
import { enviar } from "../api";
import { avisarErro, avisarSalvo } from "../avisos";
import { useDados } from "../usarDados";
import { link } from "../navegacao";
import { urlFoto } from "../config";
import { AvisoSite } from "../componentes/AvisoSite";
import { Cabecalho, Carregando, ErroComBotao } from "../componentes/Comuns";
import { ControleEstoque } from "../componentes/ControleEstoque";
import { EstadoVazio } from "../componentes/EstadoVazio";
import { dataHoraBelem } from "../../compartilhado/datas";
import { centavosParaTexto, nomeVariacao, paraCentavos, type Categoria, type Mudanca, type ProdutoDetalhe } from "../../compartilhado/produtos";

interface Formulario {
  nome: string;
  categoria: string;
  preco: string;
  atacado: string;
  custo: string;
  tecido: string;
  descricao: string;
  nota: string;
  destaque: boolean;
}

const VAZIO: Formulario = { nome: "", categoria: "", preco: "", atacado: "", custo: "", tecido: "", descricao: "", nota: "", destaque: false };
const TAMANHOS_COMUNS = ["Único", "P", "M", "G", "GG"];

function doProduto(p: ProdutoDetalhe): Formulario {
  return {
    nome: p.nome,
    categoria: p.categoria,
    preco: centavosParaTexto(p.preco_centavos),
    atacado: centavosParaTexto(p.atacado_centavos),
    custo: centavosParaTexto(p.custo_centavos),
    tecido: p.tecido ?? "",
    descricao: p.descricao ?? "",
    nota: p.nota ?? "",
    destaque: p.destaque === 1,
  };
}

/** Confere o formulário e monta o corpo para a API. Devolve a mensagem do primeiro problema. */
function validar(f: Formulario): { corpo: Record<string, unknown> } | { problema: string } {
  const preco = paraCentavos(f.preco);
  if (!f.nome.trim()) return { problema: "Escreva o nome do produto." };
  if (!f.categoria) return { problema: "Escolha a categoria." };
  if (preco === null) return { problema: "Preço de varejo inválido. Use, por exemplo, 44,99." };
  const atacado = f.atacado.trim() ? paraCentavos(f.atacado) : null;
  if (f.atacado.trim() && atacado === null) return { problema: "Preço de atacado inválido. Use, por exemplo, 39,99." };
  const custo = f.custo.trim() ? paraCentavos(f.custo) : null;
  if (f.custo.trim() && custo === null) return { problema: "Custo inválido. Use, por exemplo, 20,00." };
  return {
    corpo: {
      nome: f.nome.trim(),
      categoria: f.categoria,
      preco_centavos: preco,
      atacado_centavos: atacado,
      custo_centavos: custo,
      tecido: f.tecido,
      descricao: f.descricao,
      nota: f.nota,
      destaque: f.destaque,
    },
  };
}

function Campo({ id, rotulo, ajuda, children }: { id: string; rotulo: string; ajuda?: string; children: preact.ComponentChildren }) {
  return (
    <div class="campo">
      <label for={id}>{rotulo}</label>
      {children}
      {ajuda && <span class="ajuda">{ajuda}</span>}
    </div>
  );
}

function CamposDoProduto({ f, mudar, categorias }: { f: Formulario; mudar: (m: Partial<Formulario>) => void; categorias: Categoria[] }) {
  const texto = (campo: keyof Formulario) => (e: Event) => mudar({ [campo]: (e.target as HTMLInputElement).value });
  return (
    <div class="grade-campos">
      <Campo id="nome" rotulo="Nome">
        <input id="nome" value={f.nome} onInput={texto("nome")} maxLength={80} autoComplete="off" />
      </Campo>
      <Campo id="categoria" rotulo="Categoria">
        <select id="categoria" value={f.categoria} onChange={texto("categoria")}>
          <option value="">Escolha…</option>
          {categorias.map((c) => (
            <option key={c.id} value={c.nome}>{c.nome}{c.ativa ? "" : " (desativada)"}</option>
          ))}
        </select>
      </Campo>
      <div class="dupla">
        <Campo id="preco" rotulo="Preço de varejo (R$)">
          <input id="preco" inputMode="decimal" value={f.preco} onInput={texto("preco")} placeholder="44,99" />
        </Campo>
        <Campo id="atacado" rotulo="Atacado, 3+ peças (R$)">
          <input id="atacado" inputMode="decimal" value={f.atacado} onInput={texto("atacado")} placeholder="39,99" />
        </Campo>
      </div>
      <Campo id="custo" rotulo="Custo de compra (R$)" ajuda="Só aparece no painel. Nunca vai para o site.">
        <input id="custo" inputMode="decimal" value={f.custo} onInput={texto("custo")} placeholder="em branco se ainda não souber" />
      </Campo>
      <Campo id="tecido" rotulo="Tecido">
        <input id="tecido" value={f.tecido} onInput={texto("tecido")} maxLength={60} placeholder="Suplex" />
      </Campo>
      <Campo id="descricao" rotulo="Descrição">
        <textarea id="descricao" rows={3} value={f.descricao} onInput={texto("descricao")} maxLength={600} />
      </Campo>
      <Campo id="nota" rotulo="Observação curta" ajuda='Aparece no site em destaque, ex.: "Somente na cor preta."'>
        <input id="nota" value={f.nota} onInput={texto("nota")} maxLength={120} />
      </Campo>
      <label class="interruptor">
        <input type="checkbox" checked={f.destaque} onChange={(e) => mudar({ destaque: (e.target as HTMLInputElement).checked })} />
        <span>Destaque na página inicial do site (o site mostra até 3)</span>
      </label>
    </div>
  );
}

function NovoProduto({ categorias }: { categorias: Categoria[] }) {
  const [f, setF] = useState<Formulario>(VAZIO);
  const [tamanhos, setTamanhos] = useState<string[]>(["Único"]);
  const [outro, setOutro] = useState("");
  const [cores, setCores] = useState("");
  const [salvando, setSalvando] = useState(false);
  const mudar = (m: Partial<Formulario>) => setF({ ...f, ...m });
  // "Único" exclui os outros; escolher um tamanho tira o "Único".
  const alternar = (t: string) => {
    if (t === "Único") return setTamanhos(["Único"]);
    const sem = tamanhos.filter((x) => x !== "Único");
    setTamanhos(sem.includes(t) ? sem.filter((x) => x !== t) : [...sem, t]);
  };

  async function salvar(e: Event) {
    e.preventDefault();
    const v = validar(f);
    if ("problema" in v) return avisarErro(new Error(v.problema));
    setSalvando(true);
    try {
      const r = await enviar<Mudanca & { id: string }>("POST", "/api/produtos", {
        ...v.corpo,
        tamanhos,
        cores: cores.split(",").map((c) => c.trim()).filter(Boolean),
      });
      avisarSalvo(r);
      location.hash = `#/produtos/${r.id}`;
    } catch (erro) {
      avisarErro(erro);
    } finally {
      setSalvando(false);
    }
  }

  return (
    <form class="cartao formulario" onSubmit={salvar}>
      <CamposDoProduto f={f} mudar={mudar} categorias={categorias.filter((c) => c.ativa)} />
      <fieldset class="campo">
        <legend>Tamanhos</legend>
        <div class="atalhos escolhas">
          {TAMANHOS_COMUNS.map((t) => (
            <button key={t} type="button" class={tamanhos.includes(t) ? "principal" : undefined} aria-pressed={tamanhos.includes(t)} onClick={() => alternar(t)}>
              {t}
            </button>
          ))}
          <button type="button" class={tamanhos.length === 0 ? "principal" : undefined} aria-pressed={tamanhos.length === 0} onClick={() => setTamanhos([])}>
            Sem tamanho
          </button>
        </div>
        <div class="linha-campo">
          <input aria-label="Outro tamanho" placeholder='Outro, ex.: "42 a 46"' value={outro} onInput={(e) => setOutro((e.target as HTMLInputElement).value)} maxLength={20} />
          <button type="button" class="botao contorno" disabled={!outro.trim()} onClick={() => { setTamanhos([...tamanhos.filter((x) => x !== "Único"), outro.trim()]); setOutro(""); }}>
            <Plus size={16} aria-hidden /> Pôr
          </button>
        </div>
        <span class="ajuda">{tamanhos.length ? `Vai criar: ${tamanhos.join(", ")}.` : "Sem escolha de tamanho (ex.: perfumaria)."}</span>
      </fieldset>
      <Campo id="cores" rotulo="Cores (opcional)" ajuda="Separe por vírgula. Por enquanto o site não tem escolha de cor: o estoque vai somado por tamanho.">
        <input id="cores" value={cores} onInput={(e) => setCores((e.target as HTMLInputElement).value)} placeholder="Preto, Rosa" />
      </Campo>
      <p class="ajuda">O estoque começa como "não contado". Depois de salvar, conte as peças na tela do produto.</p>
      <div class="barra-salvar">
        <button type="submit" class="botao" disabled={salvando}>{salvando ? "Salvando…" : "Criar produto"}</button>
      </div>
    </form>
  );
}

function EditarProduto({ produto, categorias, recarregar }: { produto: ProdutoDetalhe; categorias: Categoria[]; recarregar: () => void }) {
  const [f, setF] = useState<Formulario>(() => doProduto(produto));
  const [salvando, setSalvando] = useState(false);
  const [novoTamanho, setNovoTamanho] = useState("");
  useEffect(() => setF(doProduto(produto)), [produto]);
  const mudar = (m: Partial<Formulario>) => setF({ ...f, ...m });
  const alterado = JSON.stringify(f) !== JSON.stringify(doProduto(produto));

  async function salvar(e: Event) {
    e.preventDefault();
    const v = validar(f);
    if ("problema" in v) return avisarErro(new Error(v.problema));
    setSalvando(true);
    try {
      avisarSalvo(await enviar<Mudanca>("PATCH", `/api/produtos/${produto.id}`, v.corpo), recarregar);
      recarregar();
    } catch (erro) {
      avisarErro(erro);
    } finally {
      setSalvando(false);
    }
  }

  async function acao(metodo: "POST" | "PATCH", caminho: string, corpo: unknown) {
    try {
      avisarSalvo(await enviar<Mudanca>(metodo, caminho, corpo), recarregar);
      recarregar();
    } catch (erro) {
      avisarErro(erro);
    }
  }

  const ativas = produto.variacoes.filter((v) => v.ativo === 1);
  const inativas = produto.variacoes.filter((v) => v.ativo === 0);

  return (
    <>
      {produto.ativo === 0 && (
        <div class="aviso" role="status">
          <EyeOff size={20} aria-hidden />
          <span>Este produto está fora do site. O histórico e os pedidos antigos continuam guardados.</span>
        </div>
      )}

      <form class="cartao formulario" onSubmit={salvar} id="dados">
        <h2 class="titulo-cartao">Dados do site</h2>
        <CamposDoProduto f={f} mudar={mudar} categorias={categorias} />
        <div class="barra-salvar">
          <button type="submit" class="botao" disabled={salvando || !alterado}>{salvando ? "Salvando…" : alterado ? "Salvar mudanças" : "Tudo salvo"}</button>
        </div>
      </form>

      <section class="cartao" id="estoque" aria-labelledby="titulo-estoque">
        <h2 class="titulo-cartao" id="titulo-estoque">Tamanhos e estoque</h2>
        <div class="variacoes">
          {ativas.map((v) => (
            <div class="linha-variacao" key={v.id}>
              <ControleEstoque variacao={v} produto={produto.nome} aoMudar={recarregar} />
              <div class="extras-variacao">
                <label>
                  Avisar com
                  <input type="number" inputMode="numeric" min={0} value={v.estoque_minimo} aria-label={`Estoque mínimo de ${nomeVariacao(v)}`}
                    onChange={(e) => acao("PATCH", `/api/variacoes/${v.id}`, { estoque_minimo: Number((e.target as HTMLInputElement).value) })} />
                  ou menos
                </label>
                {ativas.length > 1 && (
                  <button type="button" class="link" onClick={() => acao("PATCH", `/api/variacoes/${v.id}`, { ativo: false })}>
                    <X size={14} aria-hidden /> tirar {nomeVariacao(v)}
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
        <form class="linha-campo" onSubmit={(e) => { e.preventDefault(); if (novoTamanho.trim()) { void acao("POST", `/api/produtos/${produto.id}/variacoes`, { tamanho: novoTamanho.trim() }); setNovoTamanho(""); } }}>
          <input aria-label="Novo tamanho" placeholder="Novo tamanho, ex.: GG" value={novoTamanho} maxLength={20} onInput={(e) => setNovoTamanho((e.target as HTMLInputElement).value)} />
          <button type="submit" class="botao contorno" disabled={!novoTamanho.trim()}>
            <Plus size={16} aria-hidden /> Pôr tamanho
          </button>
        </form>
        {inativas.length > 0 && (
          <p class="ajuda">Fora de venda: {inativas.map((v) => nomeVariacao(v)).join(", ")}. Para voltar, ponha o tamanho de novo.</p>
        )}
      </section>

      <section class="cartao" id="fotos" aria-labelledby="titulo-fotos">
        <h2 class="titulo-cartao" id="titulo-fotos">Fotos</h2>
        {produto.fotos.length ? (
          <div class="grade-fotos">
            {produto.fotos.map((foto, i) => (
              <figure key={foto.id}>
                <img src={urlFoto(foto.caminho)} alt={`${produto.nome}, foto ${i + 1}`} loading="lazy" />
                {i === 0 && <figcaption>Principal</figcaption>}
              </figure>
            ))}
          </div>
        ) : (
          <EstadoVazio icone={ImageOff}>Sem foto: o produto não aparece no site até ter pelo menos uma.</EstadoVazio>
        )}
        <p class="ajuda">Enviar fotos pelo celular e mudar a ordem chega na fase F1b.</p>
      </section>

      <section class="cartao" id="historico" aria-labelledby="titulo-historico">
        <h2 class="titulo-cartao" id="titulo-historico">Histórico do estoque</h2>
        {produto.movimentos.length === 0 ? (
          <EstadoVazio icone={History}>Nenhuma mudança de estoque ainda.</EstadoVazio>
        ) : (
          <ul class="historico">
            {produto.movimentos.map((m) => (
              <li key={m.id}>
                <span class={`qtd numero ${m.qtd > 0 ? "entra" : "sai"}`}>{m.qtd > 0 ? `+${m.qtd}` : `−${Math.abs(m.qtd)}`}</span>
                <span class="o-que">
                  <b>{nomeVariacao(m)}</b> · {m.tipo === "entrada" ? "entrada" : m.tipo}
                  {m.motivo && ` · ${m.motivo}`}
                  {m.fornecedor && ` · ${m.fornecedor}`}
                </span>
                <span class="quando">{dataHoraBelem(m.criado_em)} · {m.criado_por.split("@")[0]}</span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <div class="linha-acoes">
        {produto.ativo === 1 ? (
          <button type="button" class="botao contorno" onClick={() => acao("PATCH", `/api/produtos/${produto.id}`, { ativo: false })}>
            <EyeOff size={18} aria-hidden /> Tirar do site
          </button>
        ) : (
          <button type="button" class="botao" onClick={() => acao("PATCH", `/api/produtos/${produto.id}`, { ativo: true })}>
            <Eye size={18} aria-hidden /> Voltar para o site
          </button>
        )}
      </div>
    </>
  );
}

export function ProdutoEditar({ id }: { id: string }) {
  const novo = id === "novo";
  const { dados: produto, erro, recarregar } = useDados<ProdutoDetalhe>(novo ? null : `/api/produtos/${encodeURIComponent(id)}`);
  const { dados: categorias } = useDados<Categoria[]>("/api/categorias");

  return (
    <div class="tela-produto">
      <a class="voltar" href={link("/produtos")}>
        <ArrowLeft size={18} aria-hidden /> Produtos
      </a>
      <Cabecalho titulo={novo ? "Novo produto" : (produto?.nome ?? "Produto")} />
      <AvisoSite />
      {erro && <ErroComBotao erro={erro} aoTentar={recarregar} />}
      {!categorias || (!novo && !produto && !erro) ? (
        <Carregando linhas={2} />
      ) : novo ? (
        <NovoProduto categorias={categorias} />
      ) : (
        produto && <EditarProduto produto={produto} categorias={categorias} recarregar={recarregar} />
      )}
    </div>
  );
}
