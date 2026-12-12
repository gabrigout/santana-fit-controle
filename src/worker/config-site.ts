// Configurações do site guardadas no painel: o que a tela "Site" muda e o que o catálogo envia.
//   configuracoes.site            → demonstração, cartão online, loja (endereço, e-mail, tipo), aviso, pausa
//   configuracoes.atacado_minimo  → peças para o atacado
//   configuracoes.loja.whatsapp   → número do WhatsApp do site
import type { ConfigSite } from "./catalogo";

/** O que a tela "Site" mostra e edita, num formato só. */
export interface DadosDoSite {
  pausada: boolean;
  mensagemPausa: string;
  aviso: { texto: string; ate: string | null } | null;
  loja: { endereco: string; email: string; tipo: string };
  cartaoOnlineAcrescimo: number;
  atacadoMinimo: number;
  whatsapp: string;
  demonstracao: boolean;
}

export type MudancaSite = Partial<DadosDoSite>;

interface Lidos {
  site: ConfigSite;
  atacadoMinimo: number;
  loja: Record<string, unknown> & { whatsapp: string };
}

export async function lerConfigSite(db: D1Database): Promise<Lidos> {
  const { results } = await db
    .prepare("SELECT chave, valor FROM configuracoes WHERE chave IN ('site', 'atacado_minimo', 'loja')")
    .all<{ chave: string; valor: string }>();
  const cfg = new Map(results.map((r) => [r.chave, JSON.parse(r.valor)]));
  return { site: cfg.get("site") as ConfigSite, atacadoMinimo: Number(cfg.get("atacado_minimo") ?? 3), loja: cfg.get("loja") };
}

export function dadosDoSite(l: Lidos): DadosDoSite {
  const loja = l.site.loja ?? {};
  return {
    pausada: l.site.pausada === true,
    mensagemPausa: l.site.mensagemPausa ?? "",
    aviso: l.site.aviso?.texto ? { texto: l.site.aviso.texto, ate: l.site.aviso.ate ?? null } : null,
    loja: { endereco: loja.endereco ?? "", email: loja.email ?? "", tipo: loja.tipo ?? "" },
    cartaoOnlineAcrescimo: l.site.cartaoOnlineAcrescimo,
    atacadoMinimo: l.atacadoMinimo,
    whatsapp: l.loja.whatsapp,
    demonstracao: l.site.demonstracao,
  };
}

/** Só os campos que mudaram, com o valor de antes e o de depois. */
export function diferencas(atual: DadosDoSite, mudanca: MudancaSite) {
  const antes: MudancaSite = {};
  const depois: MudancaSite = {};
  for (const chave of Object.keys(mudanca) as (keyof DadosDoSite)[]) {
    const novo = chave === "loja" ? { ...atual.loja, ...mudanca.loja } : mudanca[chave];
    if (JSON.stringify(novo) !== JSON.stringify(atual[chave])) {
      (antes as Record<string, unknown>)[chave] = atual[chave];
      (depois as Record<string, unknown>)[chave] = novo;
    }
  }
  return { antes, depois };
}

/** Endereço de exemplo do modo demonstração (não pode ir ao site com a demonstração desligada). */
export const parecaExemplo = (texto: string) => /exemplo/i.test(texto);

/** Consultas que gravam a mudança (já filtrada por `diferencas`). */
export function gravarMudancaSite(db: D1Database, l: Lidos, depois: MudancaSite): D1PreparedStatement[] {
  const consultas: D1PreparedStatement[] = [];
  const site: ConfigSite = { ...l.site };
  let mudouSite = false;
  if (depois.pausada !== undefined) { site.pausada = depois.pausada; mudouSite = true; }
  if (depois.mensagemPausa !== undefined) { site.mensagemPausa = depois.mensagemPausa; mudouSite = true; }
  if (depois.aviso !== undefined) { site.aviso = depois.aviso; mudouSite = true; }
  if (depois.cartaoOnlineAcrescimo !== undefined) { site.cartaoOnlineAcrescimo = depois.cartaoOnlineAcrescimo; mudouSite = true; }
  if (depois.demonstracao !== undefined) { site.demonstracao = depois.demonstracao; mudouSite = true; }
  if (depois.loja !== undefined) {
    // Mantém campos que a tela não edita (ex.: "pagamento"); campo vazio não vai para o site.
    const loja: Record<string, string> = { ...l.site.loja };
    for (const [k, v] of Object.entries(depois.loja)) {
      if (v) loja[k] = v;
      else delete loja[k];
    }
    site.loja = loja;
    mudouSite = true;
  }
  const salvar = (chave: string, valor: unknown) =>
    db
      .prepare("UPDATE configuracoes SET valor = ?, atualizado_em = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE chave = ?")
      .bind(JSON.stringify(valor), chave);
  if (mudouSite) consultas.push(salvar("site", site));
  if (depois.atacadoMinimo !== undefined) consultas.push(salvar("atacado_minimo", depois.atacadoMinimo));
  if (depois.whatsapp !== undefined) consultas.push(salvar("loja", { ...l.loja, whatsapp: depois.whatsapp }));
  return consultas;
}
