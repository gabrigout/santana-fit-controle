// Lançar venda: feita para o balcão, com uma mão, em menos de 30 segundos.
// Caminho mais curto: tocar no produto → (tamanho) → Salvar. Pix, pago e "levou agora" já vêm marcados.
import { useEffect, useMemo, useState } from "preact/hooks";
import { CircleAlert, Minus, Plus, Search, Tag, Trash2, UserRound, X } from "lucide-preact";
import { buscar, enviar, FalhaApi } from "../api";
import { avisarErro, avisarSalvo } from "../avisos";
import { useDados } from "../usarDados";
import { link } from "../navegacao";
import { Escolhas, Cabecalho, Carregando, ErroComBotao, FotoProduto } from "../componentes/Comuns";
import { formatarReal } from "../../compartilhado/dinheiro";
import { hojeBelem } from "../../compartilhado/datas";
import { centavosParaTexto, paraCentavos } from "../../compartilhado/produtos";
import { aplicarPromocoes, resumoDaPromocao, type Promocao } from "../../compartilhado/promocoes";
import { calcularVenda, formatarWhatsapp, NOME_PAGAMENTO, type LinhaVenda, type MetodoPagamento, type Origem, type TipoEntrega } from "../../compartilhado/venda";
import type { Cliente, DadosVenda } from "../../compartilhado/pedidos";

type Produto = DadosVenda["produtos"][number];

interface Linha {
  chave: string;
  produto: Produto;
  variacao: Produto["variacoes"][number];
  qtd: number;
  unitManual: number | null;
  motivo: string;
}

const PAGAMENTOS: MetodoPagamento[] = ["pix", "dinheiro", "credito", "debito"];
const ORIGENS: { valor: Origem; texto: string }[] = [
  { valor: "loja", texto: "Loja" },
  { valor: "whatsapp", texto: "WhatsApp" },
  { valor: "instagram", texto: "Instagram" },
];
const ENTREGAS: { valor: TipoEntrega; texto: string }[] = [
  { valor: "levou", texto: "Levou agora" },
  { valor: "retirada", texto: "Vai retirar" },
  { valor: "entrega", texto: "Entrega" },
];

const nomeTamanho = (v: { tamanho: string; cor: string }) => [v.tamanho, v.cor].filter(Boolean).join(" · ") || "sem tamanho";


export function NovaVenda() {
  const { dados, erro, recarregar } = useDados<DadosVenda>("/api/venda/dados");
  return (
    <>
      <Cabecalho titulo="Lançar venda" />
      {erro && <ErroComBotao erro={erro} aoTentar={recarregar} />}
      {!dados && !erro && <Carregando />}
      {dados && <Formulario dados={dados} aoSalvar={recarregar} />}
    </>
  );
}

function Formulario({ dados, aoSalvar }: { dados: DadosVenda; aoSalvar: () => void }) {
  const [busca, setBusca] = useState("");
  const [escolhendo, setEscolhendo] = useState<Produto | null>(null);
  const [linhas, setLinhas] = useState<Linha[]>([]);
  const [editandoPreco, setEditandoPreco] = useState<string | null>(null);
  const [pagamento, setPagamento] = useState<MetodoPagamento>("pix");
  const [pago, setPago] = useState(true);
  const [origem, setOrigem] = useState<Origem>("loja");
  const [entrega, setEntrega] = useState<TipoEntrega>("levou");
  const [bairroId, setBairroId] = useState<number | null>(null);
  const [freteManual, setFreteManual] = useState("");
  const [endereco, setEndereco] = useState({ endereco: "", numero: "", complemento: "", referencia: "" });
  const [cliente, setCliente] = useState<{ id?: number; nome: string; whatsapp: string }>({ nome: "", whatsapp: "" });
  const [sugestoes, setSugestoes] = useState<Cliente[]>([]);
  const [desconto, setDesconto] = useState("");
  const [data, setData] = useState(hojeBelem());
  const [maisOpcoes, setMaisOpcoes] = useState(false);
  const [observacoes, setObservacoes] = useState("");
  const [salvando, setSalvando] = useState(false);
  const [estoqueCurto, setEstoqueCurto] = useState<string | null>(null);

  const visiveis = useMemo(() => {
    const t = busca.trim().toLowerCase();
    return t ? dados.produtos.filter((p) => p.nome.toLowerCase().includes(t) || p.categoria.toLowerCase().includes(t)) : dados.produtos;
  }, [busca, dados.produtos]);

  // Sugestões de cliente pelo nome ou WhatsApp (só depois de 3 letras).
  useEffect(() => {
    const termo = (cliente.whatsapp.replace(/\D/g, "").length >= 4 ? cliente.whatsapp : cliente.nome).trim();
    if (cliente.id || termo.length < 3) return setSugestoes([]);
    const t = setTimeout(() => {
      buscar<Cliente[]>(`/api/clientes?busca=${encodeURIComponent(termo)}`).then((l) => setSugestoes(l.slice(0, 4))).catch(() => setSugestoes([]));
    }, 300);
    return () => clearTimeout(t);
  }, [cliente.nome, cliente.whatsapp, cliente.id]);

  const bairro = dados.bairros.find((b) => b.id === bairroId) ?? null;
  const freteManualCentavos = freteManual.trim() ? paraCentavos(freteManual) : null;
  const frete = entrega === "entrega" ? (freteManualCentavos ?? bairro?.frete_centavos ?? 0) : 0;
  const calculo = calcularVenda(
    linhas.map<LinhaVenda>((l) => ({ produto: l.produto, variacao: l.variacao, qtd: l.qtd, unitManual: l.unitManual })),
    { desconto: paraCentavos(desconto) ?? 0, pagamento, frete },
    dados.regras,
  );

  const promo = aplicarPromocoes(dados.promocoes, {
    itens: calculo.itens.map((i) => ({ produto_id: i.produtoId, categoria: dados.produtos.find((p) => p.id === i.produtoId)?.categoria ?? "", subtotal_centavos: i.subtotal })),
    bairro: entrega === "entrega" ? bairro : null,
    hoje: dados.hoje,
  });
  const descontoDigitado = paraCentavos(desconto) ?? 0;
  const oferecerDesconto = promo.desconto_centavos > 0 && descontoDigitado !== promo.desconto_centavos;
  const oferecerFrete = promo.frete_gratis && entrega === "entrega" && frete > 0;

  function aplicarPromo() {
    if (oferecerDesconto) {
      setDesconto(centavosParaTexto(promo.desconto_centavos));
      setMaisOpcoes(true);
    }
    if (oferecerFrete) setFreteManual("0,00");
  }

  function adicionar(p: Produto, v: Produto["variacoes"][number]) {
    setEscolhendo(null);
    setBusca("");
    const existente = linhas.find((l) => l.variacao.id === v.id);
    if (existente) return setLinhas(linhas.map((l) => (l === existente ? { ...l, qtd: l.qtd + 1 } : l)));
    setLinhas([...linhas, { chave: `${v.id}-${Date.now()}`, produto: p, variacao: v, qtd: 1, unitManual: null, motivo: "" }]);
  }

  function tocarProduto(p: Produto) {
    if (p.variacoes.length === 1) adicionar(p, p.variacoes[0]!);
    else setEscolhendo(escolhendo?.id === p.id ? null : p);
  }

  const mudarLinha = (chave: string, m: Partial<Linha>) => setLinhas(linhas.map((l) => (l.chave === chave ? { ...l, ...m } : l)));

  function limpar() {
    setLinhas([]);
    setCliente({ nome: "", whatsapp: "" });
    setDesconto("");
    setFreteManual("");
    setBairroId(null);
    setEndereco({ endereco: "", numero: "", complemento: "", referencia: "" });
    setObservacoes("");
    setEstoqueCurto(null);
    setEntrega("levou");
    setPagamento("pix");
    setPago(true);
    setData(hojeBelem());
  }

  async function salvar(confirmarEstoque = false) {
    if (!linhas.length) return avisarErro(new Error("Escolha pelo menos um produto."));
    if (paraCentavos(desconto || "0") === null) return avisarErro(new Error("Desconto inválido. Use, por exemplo, 5,00."));
    if (entrega === "entrega" && !bairro && freteManualCentavos === null) return avisarErro(new Error("Escolha o bairro ou digite o valor do frete."));
    setSalvando(true);
    try {
      const r = await enviar<{ id: number; total_centavos: number; mensagem: string }>("POST", "/api/vendas", {
        data,
        origem,
        cliente: cliente.id ? { id: cliente.id } : cliente.nome.trim() ? { nome: cliente.nome.trim(), whatsapp: cliente.whatsapp || null } : null,
        linhas: linhas.map((l) => ({ variacao_id: l.variacao.id, qtd: l.qtd, unit_manual_centavos: l.unitManual, motivo: l.motivo || null })),
        desconto_centavos: paraCentavos(desconto || "0") ?? 0,
        pagamento,
        pago,
        entrega: {
          tipo: entrega,
          bairro_id: entrega === "entrega" ? bairroId : null,
          frete_manual_centavos: entrega === "entrega" ? freteManualCentavos : null,
          ...(entrega === "entrega" ? endereco : {}),
        },
        observacoes: observacoes || null,
        confirmar_estoque: confirmarEstoque,
      });
      avisarSalvo({ mensagem: `Venda salva: ${formatarReal(r.total_centavos)}.`, auditoria_id: 0 });
      limpar();
      aoSalvar();
    } catch (e) {
      if (e instanceof FalhaApi && /Estoque registrado menor/.test(e.message)) setEstoqueCurto(e.message);
      else avisarErro(e);
    } finally {
      setSalvando(false);
    }
  }

  const regioes = [...new Set(dados.bairros.map((b) => b.regiao))];

  return (
    <div class="tela-venda">
      {/* 1. Produtos */}
      <section class="cartao" aria-labelledby="titulo-produtos">
        <h2 class="titulo-cartao" id="titulo-produtos">Produtos</h2>
        <label class="campo-busca">
          <Search size={18} aria-hidden />
          <span class="so-leitor">Buscar produto</span>
          <input type="search" placeholder="Buscar produto" value={busca} onInput={(e) => setBusca((e.target as HTMLInputElement).value)} />
        </label>
        <ul class="escolha-produtos" aria-label="Toque para pôr na venda">
          {visiveis.map((p) => (
            <li key={p.id}>
              <button type="button" class={`linha-escolha${escolhendo?.id === p.id ? " aberto" : ""}`} onClick={() => tocarProduto(p)}>
                <FotoProduto arquivo={p.foto} nome={p.nome} tamanho={44} />
                <span class="info">
                  <b>{p.nome}</b>
                  <span class="apoio numero">
                    {formatarReal(p.preco_centavos)}
                    {p.atacado_centavos !== null && ` · atacado ${formatarReal(p.atacado_centavos)}`}
                  </span>
                </span>
                <Plus size={20} aria-hidden class="mais" />
              </button>
              {escolhendo?.id === p.id && (
                <div class="tamanhos-escolha" role="group" aria-label={`Tamanho de ${p.nome}`}>
                  {p.variacoes.map((v) => (
                    <button key={v.id} type="button" class="botao contorno pequeno" onClick={() => adicionar(p, v)}>
                      {nomeTamanho(v)}
                      {v.estoque !== null && <span class={`qtd-estoque${v.estoque <= 0 ? " zero" : ""}`}>{Math.max(0, v.estoque)}</span>}
                    </button>
                  ))}
                </div>
              )}
            </li>
          ))}
        </ul>
      </section>

      {/* 2. A venda */}
      <section class="cartao" aria-labelledby="titulo-venda">
        <h2 class="titulo-cartao" id="titulo-venda">Na venda</h2>
        {linhas.length === 0 ? (
          <p class="linha-apoio">Toque num produto acima para pôr na venda.</p>
        ) : (
          <ul class="linhas-venda">
            {linhas.map((l, i) => {
              const item = calculo.itens[i]!;
              return (
                <li key={l.chave}>
                  <div class="linha-topo">
                    <span class="info">
                      <b>{l.produto.nome}</b>
                      <span class="apoio">{nomeTamanho(l.variacao)}</span>
                    </span>
                    <button type="button" class="botao-icone claro" aria-label={`Tirar ${l.produto.nome}`} onClick={() => setLinhas(linhas.filter((x) => x !== l))}>
                      <Trash2 size={18} aria-hidden />
                    </button>
                  </div>
                  <div class="linha-baixo">
                    <div class="botoes-estoque">
                      <button type="button" class="botao-estoque" aria-label="Menos 1" disabled={l.qtd <= 1} onClick={() => mudarLinha(l.chave, { qtd: l.qtd - 1 })}><Minus size={18} aria-hidden /></button>
                      <span class="numero-estoque numero" aria-label={`${l.qtd} peças`}>{l.qtd}</span>
                      <button type="button" class="botao-estoque" aria-label="Mais 1" onClick={() => mudarLinha(l.chave, { qtd: l.qtd + 1 })}><Plus size={18} aria-hidden /></button>
                    </div>
                    <button type="button" class={`preco-linha numero${item.ajustado ? " ajustado" : ""}`} onClick={() => setEditandoPreco(editandoPreco === l.chave ? null : l.chave)} aria-label="Mudar o preço desta peça">
                      {l.qtd} × {formatarReal(item.unit)}
                      <b>{formatarReal(item.subtotal)}</b>
                    </button>
                  </div>
                  {editandoPreco === l.chave && (
                    <div class="ajuste-preco">
                      <input inputMode="decimal" aria-label="Preço da peça (R$)" placeholder={centavosParaTexto(item.unitTabela)} defaultValue={l.unitManual === null ? "" : centavosParaTexto(l.unitManual)}
                        onInput={(e) => mudarLinha(l.chave, { unitManual: paraCentavos((e.target as HTMLInputElement).value) })} />
                      <input aria-label="Motivo do preço diferente" placeholder="Motivo (obrigatório)" value={l.motivo} maxLength={120}
                        onInput={(e) => mudarLinha(l.chave, { motivo: (e.target as HTMLInputElement).value })} />
                      <button type="button" class="link" onClick={() => { mudarLinha(l.chave, { unitManual: null, motivo: "" }); setEditandoPreco(null); }}>voltar ao preço da tabela</button>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {/* 3. Pagamento, entrega, cliente */}
      <section class="cartao grade-campos" aria-label="Pagamento e entrega">
        <Escolhas
          rotulo="Pagamento"
          valor={pagamento}
          aoMudar={setPagamento}
          opcoes={PAGAMENTOS.map((m) => ({
            valor: m,
            texto: m === "credito" ? `Crédito +${dados.regras.acrescimoCartao.credito / 100}%` : m === "debito" ? `Débito +${dados.regras.acrescimoCartao.debito / 100}%` : NOME_PAGAMENTO[m],
          }))}
        />
        <label class="interruptor">
          <input type="checkbox" checked={pago} onChange={(e) => setPago((e.target as HTMLInputElement).checked)} />
          <span>Já recebi o pagamento</span>
        </label>
        <Escolhas rotulo="Entrega" valor={entrega} aoMudar={setEntrega} opcoes={ENTREGAS} />
        {entrega === "entrega" && (
          <div class="grade-campos bloco-entrega">
            <div class="campo">
              <label for="bairro">Bairro</label>
              <select id="bairro" value={bairroId ?? ""} onChange={(e) => setBairroId(Number((e.target as HTMLSelectElement).value) || null)}>
                <option value="">Escolha…</option>
                {regioes.map((r) => (
                  <optgroup key={r} label={r}>
                    {dados.bairros.filter((b) => b.regiao === r).map((b) => (
                      <option key={b.id} value={b.id}>{b.nome} · {b.frete_centavos === null ? "a combinar" : formatarReal(b.frete_centavos)}</option>
                    ))}
                  </optgroup>
                ))}
              </select>
            </div>
            <div class="dupla">
              <div class="campo">
                <label for="endereco-venda">Endereço</label>
                <input id="endereco-venda" value={endereco.endereco} maxLength={160} onInput={(e) => setEndereco({ ...endereco, endereco: (e.target as HTMLInputElement).value })} />
              </div>
              <div class="campo">
                <label for="numero-venda">Número</label>
                <input id="numero-venda" value={endereco.numero} maxLength={20} onInput={(e) => setEndereco({ ...endereco, numero: (e.target as HTMLInputElement).value })} />
              </div>
            </div>
            <div class="campo">
              <label for="referencia-venda">Complemento ou referência</label>
              <input id="referencia-venda" value={endereco.referencia} maxLength={120} onInput={(e) => setEndereco({ ...endereco, referencia: (e.target as HTMLInputElement).value })} />
            </div>
            <div class="campo">
              <label for="frete-manual">Frete (R$)</label>
              <input id="frete-manual" inputMode="decimal" value={freteManual} placeholder={bairro?.frete_centavos != null ? `${centavosParaTexto(bairro.frete_centavos)} pela tabela` : "valor combinado"}
                onInput={(e) => setFreteManual((e.target as HTMLInputElement).value)} />
            </div>
          </div>
        )}
        <Escolhas rotulo="Venda pelo" valor={origem} aoMudar={setOrigem} opcoes={ORIGENS} />

        <fieldset class="campo">
          <legend>Cliente (opcional)</legend>
          {cliente.id ? (
            <div class="cliente-escolhida">
              <UserRound size={18} aria-hidden />
              <span>{cliente.nome}{cliente.whatsapp && ` · ${formatarWhatsapp(cliente.whatsapp)}`}</span>
              <button type="button" class="botao-icone claro" aria-label="Trocar cliente" onClick={() => setCliente({ nome: "", whatsapp: "" })}><X size={16} aria-hidden /></button>
            </div>
          ) : (
            <>
              <div class="dupla">
                <input aria-label="Nome da cliente" placeholder="Nome" value={cliente.nome} maxLength={80} onInput={(e) => setCliente({ ...cliente, nome: (e.target as HTMLInputElement).value })} />
                <input aria-label="WhatsApp da cliente" placeholder="WhatsApp" inputMode="tel" value={cliente.whatsapp} onInput={(e) => setCliente({ ...cliente, whatsapp: (e.target as HTMLInputElement).value })} />
              </div>
              {sugestoes.length > 0 && (
                <ul class="sugestoes" aria-label="Clientes encontradas">
                  {sugestoes.map((s) => (
                    <li key={s.id}>
                      <button type="button" onClick={() => { setCliente({ id: s.id, nome: s.nome, whatsapp: s.whatsapp ?? "" }); if (s.bairro_id) setBairroId(s.bairro_id); if (s.endereco) setEndereco({ endereco: s.endereco ?? "", numero: s.numero ?? "", complemento: s.complemento ?? "", referencia: s.referencia ?? "" }); }}>
                        <b>{s.nome}</b> {s.whatsapp && formatarWhatsapp(s.whatsapp)} · {s.pedidos} {s.pedidos === 1 ? "compra" : "compras"}
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </>
          )}
        </fieldset>

        <button type="button" class="link" onClick={() => setMaisOpcoes(!maisOpcoes)}>{maisOpcoes ? "menos opções" : "desconto, outra data, observação"}</button>
        {maisOpcoes && (
          <div class="grade-campos">
            <div class="dupla">
              <div class="campo">
                <label for="desconto">Desconto (R$)</label>
                <input id="desconto" inputMode="decimal" value={desconto} placeholder="0,00" onInput={(e) => setDesconto((e.target as HTMLInputElement).value)} />
              </div>
              <div class="campo">
                <label for="data-venda">Data</label>
                <input id="data-venda" type="date" value={data} max={hojeBelem()} onInput={(e) => setData((e.target as HTMLInputElement).value)} />
              </div>
            </div>
            <div class="campo">
              <label for="obs-venda">Observação</label>
              <input id="obs-venda" value={observacoes} maxLength={300} onInput={(e) => setObservacoes((e.target as HTMLInputElement).value)} />
            </div>
          </div>
        )}
      </section>

      {estoqueCurto && (
        <div class="aviso problema" role="alert">
          <CircleAlert size={20} aria-hidden />
          <span>{estoqueCurto}</span>
          <button type="button" class="botao pequeno" onClick={() => salvar(true)}>Vender assim mesmo</button>
        </div>
      )}

      {(oferecerDesconto || oferecerFrete) && (
        <div class="aviso-promocao" role="status">
          <Tag size={20} aria-hidden />
          <span>
            <strong>{[oferecerDesconto ? promo.desconto_de : null, oferecerFrete ? promo.frete_de : null].filter((p): p is Promocao => !!p).map((p) => p.nome).join(" + ")}</strong>
            <small>
              {[oferecerDesconto && `${resumoDaPromocao(promo.desconto_de!)}: −${formatarReal(promo.desconto_centavos)}`, oferecerFrete && "frete grátis"].filter(Boolean).join(" · ")}
            </small>
          </span>
          <button type="button" class="botao pequeno preto" onClick={aplicarPromo}>Aplicar</button>
        </div>
      )}

      {/* Prévia e salvar, sempre à mão */}
      <div class="barra-venda" aria-live="polite">
        <div class="previa">
          <span class="apoio">
            {calculo.pecas} {calculo.pecas === 1 ? "peça" : "peças"} · {calculo.atacado ? "atacado" : `varejo${calculo.pecas > 0 ? ` (atacado com ${dados.regras.atacadoMinimo})` : ""}`}
            {calculo.acrescimo > 0 && ` · +${formatarReal(calculo.acrescimo)} cartão`}
            {calculo.frete > 0 && ` · frete ${formatarReal(calculo.frete)}`}
            {calculo.desconto > 0 && ` · −${formatarReal(calculo.desconto)}`}
          </span>
          <b class="numero">{formatarReal(calculo.total)}</b>
        </div>
        <button type="button" class="botao" disabled={salvando || !linhas.length} onClick={() => salvar(false)}>
          {salvando ? "Salvando…" : "Salvar venda"}
        </button>
      </div>
      <p class="linha-apoio centro"><a href={link("/pedidos")}>Ver pedidos em andamento</a></p>
    </div>
  );
}
