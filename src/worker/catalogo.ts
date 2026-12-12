import { hojeBelem } from "../compartilhado/datas";
// Catálogo do site no formato do contrato (santana-fit-site/docs/painel.md):
// o mesmo objeto que as páginas recebem como window.SANTANA.
//
// O arquivo é público (o site entrega a qualquer visitante): nunca entra custo,
// margem, cliente, pedido ou qualquer dado interno.

export interface ProdutoDoSite {
  id: string;
  nome: string;
  categoria: string;
  preco: number;
  atacado: number | null;
  tamanhos: string[];
  tecido?: string;
  descricao: string;
  fotos: string[];
  destaque: boolean;
  nota?: string;
  esgotado?: boolean;
  estoque?: number;
  estoquePorTamanho?: Record<string, number>;
}

export interface CatalogoDoSite {
  demonstracao: boolean;
  whatsapp: string;
  atacadoMinimo: number;
  cartaoOnlineAcrescimo: number;
  loja: Record<string, string>;
  depoimentos: { nome: string; texto: string }[];
  categorias: string[];
  produtos: ProdutoDoSite[];
  /** Só as promoções no ar hoje; o campo some quando não há nenhuma (F5c). */
  promocoes?: { id: number; nome: string; tipo: string; alvo_tipo: string; alvo: string | null; valor: number; inicio: string; fim: string }[];
  aviso?: { texto: string; ate?: string };
  pausada: boolean;
  mensagemPausa?: string;
}

/** Configuração "site" guardada em configuracoes (editada na tela Site, fase F5b). */
export interface ConfigSite {
  demonstracao: boolean;
  cartaoOnlineAcrescimo: number;
  loja: Record<string, string>;
  aviso: { texto: string; ate?: string | null } | null;
  pausada: boolean;
  mensagemPausa: string;
}

export interface LinhasDoCatalogo {
  site: ConfigSite;
  whatsapp: string;
  atacadoMinimo: number;
  categorias: { nome: string }[];
  produtos: {
    id: string;
    nome: string;
    categoria: string;
    preco_centavos: number;
    atacado_centavos: number | null;
    tecido: string | null;
    descricao: string | null;
    destaque: number;
    nota: string | null;
  }[];
  variacoes: { produto_id: string; tamanho: string; estoque: number | null }[];
  fotos: { produto_id: string; caminho: string }[];
  depoimentos: { nome: string; texto: string; exemplo: number }[];
}

const reais = (centavos: number) => Math.round(centavos) / 100;

function agrupar<T extends { produto_id: string }>(linhas: T[]): Map<string, T[]> {
  const mapa = new Map<string, T[]>();
  for (const l of linhas) {
    const lista = mapa.get(l.produto_id);
    if (lista) lista.push(l);
    else mapa.set(l.produto_id, [l]);
  }
  return mapa;
}

/**
 * Monta o catálogo. As linhas já vêm filtradas (só ativos) e ordenadas.
 * Regras:
 *  - produto sem foto ou sem variação ativa fica de fora (o site o descartaria);
 *  - produto de categoria desativada fica de fora;
 *  - estoque, estoquePorTamanho e esgotado só aparecem se todas as variações já foram contadas;
 *  - depoimentos de exemplo só saem com a demonstração ligada;
 *  - aviso vencido não sai.
 */
export function montarCatalogo(l: LinhasDoCatalogo, agora: Date = new Date()): CatalogoDoSite {
  const categorias = l.categorias.map((c) => c.nome);
  const ativas = new Set(categorias);
  const variacoesPor = agrupar(l.variacoes);
  const fotosPor = agrupar(l.fotos);

  const produtos: ProdutoDoSite[] = [];
  for (const p of l.produtos) {
    const variacoes = variacoesPor.get(p.id) ?? [];
    const fotos = (fotosPor.get(p.id) ?? []).map((f) => f.caminho);
    if (!ativas.has(p.categoria) || variacoes.length === 0 || fotos.length === 0) continue;

    const tamanhos = [...new Set(variacoes.map((v) => v.tamanho))].filter((t) => t !== "");
    const produto: ProdutoDoSite = {
      id: p.id,
      nome: p.nome,
      categoria: p.categoria,
      preco: reais(p.preco_centavos),
      atacado: p.atacado_centavos == null ? null : reais(p.atacado_centavos),
      tamanhos,
      descricao: p.descricao ?? "",
      fotos,
      destaque: p.destaque === 1,
    };
    if (p.tecido) produto.tecido = p.tecido;
    if (p.nota) produto.nota = p.nota;

    if (variacoes.every((v) => v.estoque !== null)) {
      const saldo = (v: { estoque: number | null }) => Math.max(0, v.estoque ?? 0);
      produto.estoque = variacoes.reduce((s, v) => s + saldo(v), 0);
      produto.esgotado = produto.estoque === 0;
      if (tamanhos.length) {
        const porTamanho: Record<string, number> = {};
        for (const v of variacoes) {
          if (v.tamanho !== "") porTamanho[v.tamanho] = (porTamanho[v.tamanho] ?? 0) + saldo(v);
        }
        produto.estoquePorTamanho = porTamanho;
      }
    }
    produtos.push(produto);
  }

  const catalogo: CatalogoDoSite = {
    demonstracao: l.site.demonstracao,
    whatsapp: l.whatsapp,
    atacadoMinimo: l.atacadoMinimo,
    cartaoOnlineAcrescimo: l.site.cartaoOnlineAcrescimo,
    loja: l.site.loja,
    depoimentos: l.depoimentos
      .filter((d) => l.site.demonstracao || d.exemplo === 0)
      .map(({ nome, texto }) => ({ nome, texto })),
    categorias,
    produtos,
    pausada: l.site.pausada,
  };
  if (l.site.pausada && l.site.mensagemPausa) catalogo.mensagemPausa = l.site.mensagemPausa;
  const aviso = l.site.aviso;
  if (aviso?.texto && (!aviso.ate || new Date(aviso.ate) > agora)) {
    catalogo.aviso = aviso.ate ? { texto: aviso.texto, ate: aviso.ate } : { texto: aviso.texto };
  }
  return catalogo;
}

/** Lê do D1 tudo o que o catálogo precisa, numa ida só ao banco. */
export async function carregarCatalogo(db: D1Database, agora: Date = new Date()): Promise<CatalogoDoSite> {
  const [config, categorias, produtos, variacoes, fotos, depoimentos] = await db.batch([
    db.prepare("SELECT chave, valor FROM configuracoes WHERE chave IN ('site', 'loja', 'atacado_minimo')"),
    db.prepare("SELECT nome FROM categorias WHERE ativa = 1 ORDER BY ordem, id"),
    db.prepare(
      `SELECT id, nome, categoria, preco_centavos, atacado_centavos, tecido, descricao, destaque, nota
       FROM produtos WHERE ativo = 1 ORDER BY ordem, id`,
    ),
    db.prepare(
      `SELECT v.produto_id, v.tamanho, v.estoque FROM variacoes v JOIN produtos p ON p.id = v.produto_id
       WHERE v.ativo = 1 AND p.ativo = 1 ORDER BY v.produto_id, v.ordem, v.id`,
    ),
    db.prepare(
      `SELECT f.produto_id, f.caminho FROM fotos f JOIN produtos p ON p.id = f.produto_id
       WHERE p.ativo = 1 ORDER BY f.produto_id, f.ordem, f.id`,
    ),
    db.prepare("SELECT nome, texto, exemplo FROM depoimentos WHERE ativo = 1 ORDER BY ordem, id"),
  ]);

  const cfg = new Map((config!.results as { chave: string; valor: string }[]).map((r) => [r.chave, JSON.parse(r.valor)]));
  const hoje = hojeBelem(agora);
  const noAr = await db
    .prepare("SELECT id, nome, tipo, alvo_tipo, alvo, valor, inicio, fim FROM promocoes WHERE ativa = 1 AND inicio <= ? AND fim >= ? ORDER BY id")
    .bind(hoje, hoje)
    .all<NonNullable<CatalogoDoSite["promocoes"]>[number]>();
  const catalogo = montarCatalogo(
    {
      site: cfg.get("site") as ConfigSite,
      whatsapp: (cfg.get("loja") as { whatsapp: string }).whatsapp,
      atacadoMinimo: Number(cfg.get("atacado_minimo") ?? 3),
      categorias: categorias!.results as LinhasDoCatalogo["categorias"],
      produtos: produtos!.results as LinhasDoCatalogo["produtos"],
      variacoes: variacoes!.results as LinhasDoCatalogo["variacoes"],
      fotos: fotos!.results as LinhasDoCatalogo["fotos"],
      depoimentos: depoimentos!.results as LinhasDoCatalogo["depoimentos"],
    },
    agora,
  );
  return noAr.results.length ? { ...catalogo, promocoes: noAr.results } : catalogo;
}
