// Pedidos do site entrando no painel (fase F4). O site manda um evento a cada passo do
// pedido (criado, pago, estornado, cancelado) para POST /interno/eventos.
// Contrato: docs/integracao.md.
//
// Garantias:
//   * evento repetido (mesmo id) não faz nada de novo;
//   * dois eventos ao mesmo tempo para o mesmo pedido (ex.: o webhook e a volta da cliente
//     confirmando o mesmo pagamento) não baixam o estoque duas vezes;
//   * "pago" sem "criado" cria o pedido já pago;
//   * pedido do site só conta como venda e só baixa o estoque depois de pago.
import { z } from "zod";
import { hojeBelem } from "../compartilhado/datas";
import { normalizarWhatsapp } from "../compartilhado/venda";
import { calcularTaxa } from "../compartilhado/financeiro";
import { nomeVariacao } from "../compartilhado/produtos";
import { taxasDaLoja } from "./rotas/financeiro";

const AGORA = "strftime('%Y-%m-%dT%H:%M:%fZ', 'now')";
const textoOpcional = (max: number) =>
  z.string().trim().max(max).transform((v) => (v === "" ? null : v)).nullable().optional();

export const TIPOS_EVENTO = ["pedido.criado", "pedido.pago", "pedido.estornado", "pedido.cancelado"] as const;
export type TipoEvento = (typeof TIPOS_EVENTO)[number];

const esquemaPedido = z.object({
  order_nsu: z.string().regex(/^SF-\d{8}-[0-9a-z]{4,16}$/i, "order_nsu inválido."),
  origem: z.literal("site").default("site"),
  // Itens, cliente, entrega e total vêm completos no "criado". Nos outros eventos são opcionais:
  // o site pode mandar só o número do pedido e o pagamento.
  itens: z
    .array(
      z.object({
        produto_id: z.string().trim().min(1).max(80),
        nome: textoOpcional(100),
        variacao: z.string().trim().max(40).default("Único"),
        qtd: z.number().int().min(1).max(50),
        unit_centavos: z.number().int().min(0).max(1_000_000),
      }),
    )
    .min(1, "Pedido sem itens.")
    .max(30)
    .optional(),
  atacado: z.boolean().optional(),
  frete_centavos: z.number().int().min(0).max(100_000).default(0),
  total_centavos: z.number().int().min(0).max(10_000_000).optional(),
  cliente: z.object({ nome: z.string().trim().min(1).max(80), whatsapp: z.string().trim().max(30).nullable().optional() }).optional(),
  entrega: z
    .object({
      tipo: z.enum(["entrega", "retirada"]),
      regiao: textoOpcional(40),
      bairro: textoOpcional(60),
      endereco: textoOpcional(160),
      numero: textoOpcional(20),
      complemento: textoOpcional(80),
      referencia: textoOpcional(120),
      cep: textoOpcional(9),
    })
    .optional(),
  pagamento: z
    .object({
      metodo: z.enum(["pix", "credito", "debito"]).nullable().optional(),
      parcelas: z.number().int().min(1).max(24).default(1),
      transaction_nsu: textoOpcional(80),
      slug: textoOpcional(80),
      comprovante_url: z.string().trim().url().max(300).refine((u) => u.startsWith("https://"), "Comprovante precisa ser https.").nullable().optional(),
    })
    .optional(),
});

export const esquemaEvento = z
  .object({
    id: z.string().trim().min(6, "id do evento curto demais.").max(80),
    tipo: z.enum(TIPOS_EVENTO, { message: "Tipo de evento desconhecido." }),
    ocorrido_em: z
      .string()
      .refine((s) => /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(s) && !Number.isNaN(Date.parse(s)), "ocorrido_em inválido (use ISO com fuso)."),
    pedido: esquemaPedido,
  })
  .superRefine((ev, ctx) => {
    const p = ev.pedido;
    if (ev.tipo === "pedido.criado" && !p.itens) ctx.addIssue({ code: "custom", path: ["pedido", "itens"], message: "O pedido.criado precisa dos itens." });
    if (p.itens) {
      for (const campo of ["cliente", "entrega", "total_centavos"] as const) {
        if (p[campo] === undefined) ctx.addIssue({ code: "custom", path: ["pedido", campo], message: "Falta este campo (obrigatório quando vêm os itens)." });
      }
    }
  });
export type EventoSite = z.infer<typeof esquemaEvento>;

export interface ResultadoEvento {
  resultado: "feito" | "repetido" | "ignorado";
  mensagem: string;
  pedido_id: number | null;
}

/** Erro que não adianta o site mandar de novo (o pedido existe mas não é do site, por exemplo). */
export class EventoRecusado extends Error {}

/** "pago" sem os itens de um pedido que o painel ainda não tem: o site manda o "criado" e tenta de novo. */
export class PedidoDesconhecido extends Error {}

/** Evento com o pedido completo (o esquema garante cliente, entrega e total quando há itens). */
type EventoCompleto = EventoSite & {
  pedido: EventoSite["pedido"] & {
    itens: NonNullable<EventoSite["pedido"]["itens"]>;
    cliente: NonNullable<EventoSite["pedido"]["cliente"]>;
    entrega: NonNullable<EventoSite["pedido"]["entrega"]>;
    total_centavos: number;
  };
};

interface PedidoAtual {
  id: number;
  origem: string;
  total_centavos: number;
  status_pagamento: "aguardando" | "pago" | "estornado" | "cancelado";
  status_logistica: string;
}

interface ItemParaEstoque {
  variacao_id: number | null;
  qtd: number;
  contado: boolean; // o tamanho já teve o estoque contado (estoque não é NULL)
}

/** "Belém" e "belem" são o mesmo bairro; acentos e maiúsculas não importam. */
const chave = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();

/** Linha de pedido, cliente, itens e entrega de um pedido que ainda não existe no painel. */
async function planoDeCriacao(db: D1Database, ev: EventoCompleto) {
  const p = ev.pedido;
  const nsu = p.order_nsu;
  const ids = [...new Set(p.itens.map((i) => i.produto_id))];
  const marcas = ids.map(() => "?").join(",");
  const [produtosR, variacoesR, bairrosR] = await db.batch([
    db.prepare(`SELECT id, nome, preco_centavos, atacado_centavos, custo_centavos FROM produtos WHERE id IN (${marcas})`).bind(...ids),
    db.prepare(`SELECT id, produto_id, tamanho, cor, estoque, ativo FROM variacoes WHERE produto_id IN (${marcas}) ORDER BY ativo DESC, ordem, id`).bind(...ids),
    p.entrega.tipo === "entrega" && p.entrega.bairro
      ? db.prepare("SELECT id, nome, regiao FROM bairros WHERE ativo = 1")
      : db.prepare("SELECT id, nome, regiao FROM bairros WHERE 0"),
  ]);
  type Prod = { id: string; nome: string; preco_centavos: number; atacado_centavos: number | null; custo_centavos: number | null };
  type Var = { id: number; produto_id: string; tamanho: string; cor: string; estoque: number | null; ativo: number };
  const produtos = new Map((produtosR!.results as Prod[]).map((x) => [x.id, x]));
  const variacoes = variacoesR!.results as Var[];

  const itens = p.itens.map((i) => {
    const prod = produtos.get(i.produto_id) ?? null;
    const doProduto = variacoes.filter((v) => v.produto_id === i.produto_id);
    const alvo = chave(i.variacao);
    const v =
      doProduto.find((x) => chave(x.tamanho) === alvo || chave(nomeVariacao(x)) === alvo || chave(`${x.tamanho} ${x.cor}`) === alvo) ??
      (doProduto.filter((x) => x.ativo).length === 1 ? doProduto.find((x) => x.ativo)! : null);
    return {
      produto_id: prod ? prod.id : null,
      variacao_id: v ? v.id : null,
      contado: v ? v.estoque !== null : false,
      nome: prod?.nome ?? i.nome ?? i.produto_id,
      variacao: v ? nomeVariacao(v) : i.variacao || null,
      qtd: i.qtd,
      unit: i.unit_centavos,
      custo: prod?.custo_centavos ?? null,
      atacado: !!prod && prod.atacado_centavos !== null && prod.atacado_centavos !== prod.preco_centavos && i.unit_centavos === prod.atacado_centavos,
    };
  });

  const bairro =
    p.entrega.tipo === "entrega" && p.entrega.bairro
      ? ((bairrosR!.results as { id: number; nome: string; regiao: string }[]).find(
          (b) => chave(b.nome) === chave(p.entrega.bairro!) && (!p.entrega.regiao || chave(b.regiao) === chave(p.entrega.regiao)),
        ) ?? null)
      : null;

  const subtotal = itens.reduce((s, i) => s + i.unit * i.qtd, 0);
  const diferenca = p.total_centavos - subtotal - p.frete_centavos;
  const entrega = p.entrega.tipo === "entrega";

  // Cliente: a mesma pessoa é achada pelo WhatsApp; sem WhatsApp válido, entra como cliente nova.
  const whatsapp = p.cliente.whatsapp ? normalizarWhatsapp(p.cliente.whatsapp) : null;
  const existente = whatsapp ? await db.prepare("SELECT id FROM clientes WHERE whatsapp = ?").bind(whatsapp).first<number>("id") : null;
  const comandos: D1PreparedStatement[] = [];
  let clienteSql = "?";
  const clienteParam: unknown[] = [existente];
  if (!existente) {
    comandos.push(
      db
        .prepare("INSERT INTO clientes (nome, whatsapp, bairro_id, endereco, numero, complemento, referencia, cep) VALUES (?, ?, ?, ?, ?, ?, ?, ?)")
        .bind(
          p.cliente.nome, whatsapp, bairro?.id ?? null,
          entrega ? (p.entrega.endereco ?? null) : null, entrega ? (p.entrega.numero ?? null) : null,
          entrega ? (p.entrega.complemento ?? null) : null, entrega ? (p.entrega.referencia ?? null) : null,
          entrega ? (p.entrega.cep ?? null) : null,
        ),
    );
    clienteSql = "last_insert_rowid()"; // o INSERT do pedido vem logo em seguida
    clienteParam.length = 0;
  }

  const atacado = p.atacado ?? itens.some((i) => i.atacado);
  comandos.push(
    db
      .prepare(
        `INSERT INTO pedidos (order_nsu, origem, cliente_id, data_venda, status_pagamento, status_logistica, preco_tipo,
           subtotal_centavos, desconto_centavos, acrescimo_centavos, frete_centavos, total_centavos,
           entrega_tipo, bairro_id, regiao, bairro, endereco, numero, complemento, referencia, cep, criado_por, criado_em)
         VALUES (?, 'site', ${clienteSql}, ?, 'aguardando', 'novo', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'site', ?)`,
      )
      .bind(
        nsu, ...clienteParam, hojeBelem(new Date(ev.ocorrido_em)), atacado ? "atacado" : "varejo",
        subtotal, Math.max(0, -diferenca), Math.max(0, diferenca), p.frete_centavos, p.total_centavos,
        entrega ? "entrega" : "retirada", bairro?.id ?? null,
        entrega ? (bairro?.regiao ?? p.entrega.regiao ?? null) : null, entrega ? (bairro?.nome ?? p.entrega.bairro ?? null) : null,
        entrega ? (p.entrega.endereco ?? null) : null, entrega ? (p.entrega.numero ?? null) : null,
        entrega ? (p.entrega.complemento ?? null) : null, entrega ? (p.entrega.referencia ?? null) : null,
        entrega ? (p.entrega.cep ?? null) : null, new Date(ev.ocorrido_em).toISOString(),
      ),
  );
  const pedidoId = "(SELECT id FROM pedidos WHERE order_nsu = ?)";
  for (const i of itens) {
    comandos.push(
      db
        .prepare(
          `INSERT INTO pedido_itens (pedido_id, produto_id, variacao_id, nome_snapshot, variacao_snapshot, qtd, unit_centavos, custo_unit_centavos)
           VALUES (${pedidoId}, ?, ?, ?, ?, ?, ?, ?)`,
        )
        .bind(nsu, i.produto_id, i.variacao_id, i.nome, i.variacao, i.qtd, i.unit, i.custo),
    );
  }
  if (entrega) comandos.push(db.prepare(`INSERT INTO entregas (pedido_id) VALUES (${pedidoId})`).bind(nsu));

  return {
    comandos,
    estoque: itens.map((i): ItemParaEstoque => ({ variacao_id: i.variacao_id, qtd: i.qtd, contado: i.contado })),
    clienteNova: !existente,
    semTamanho: itens.filter((i) => i.variacao_id === null).length,
  };
}

/** Marca como pago, grava o pagamento e baixa o estoque dos tamanhos já contados. */
async function planoDePagamento(db: D1Database, ev: EventoSite, total: number, estoque: ItemParaEstoque[], reabrir: boolean) {
  const p = ev.pedido;
  const nsu = p.order_nsu;
  const metodo = p.pagamento?.metodo ?? "pix";
  const taxa = calcularTaxa(total, metodo, await taxasDaLoja(db));
  const pagoEm = new Date(ev.ocorrido_em).toISOString();
  const pedidoId = "(SELECT id FROM pedidos WHERE order_nsu = ?)";
  const comandos: D1PreparedStatement[] = [
    db
      .prepare(
        `UPDATE pedidos SET status_pagamento = 'pago', pago_em = ?, taxa_pagamento_centavos = ?,
           total_centavos = ?, acrescimo_centavos = MAX(0, ? - subtotal_centavos - frete_centavos),
           desconto_centavos = MAX(0, subtotal_centavos + frete_centavos - ?),
           ${reabrir ? "status_logistica = 'novo', cancelado_em = NULL," : ""} atualizado_em = ${AGORA}
         WHERE order_nsu = ?`,
      )
      .bind(pagoEm, taxa, total, total, total, nsu),
    db
      .prepare(
        `INSERT INTO pagamentos (pedido_id, metodo, canal, parcelas, valor_bruto_centavos, taxa_centavos, valor_liquido_centavos,
           transaction_nsu, slug, comprovante_url, status, pago_em)
         VALUES (${pedidoId}, ?, 'infinitepay', ?, ?, ?, ?, ?, ?, ?, 'pago', ?)`,
      )
      .bind(
        nsu, metodo, p.pagamento?.parcelas ?? 1, total, taxa, total - taxa,
        p.pagamento?.transaction_nsu ?? null, p.pagamento?.slug ?? null, p.pagamento?.comprovante_url ?? null, pagoEm,
      ),
  ];
  const porVariacao = new Map<number, number>();
  for (const i of estoque) if (i.variacao_id !== null && i.contado) porVariacao.set(i.variacao_id, (porVariacao.get(i.variacao_id) ?? 0) + i.qtd);
  for (const [variacaoId, qtd] of porVariacao) {
    comandos.push(db.prepare("UPDATE variacoes SET estoque = estoque - ? WHERE id = ? AND estoque IS NOT NULL").bind(qtd, variacaoId));
    comandos.push(
      db
        .prepare(`INSERT INTO movimentos_estoque (variacao_id, tipo, qtd, motivo, pedido_id, criado_por) VALUES (?, 'venda', ?, ?, ${pedidoId}, 'site')`)
        .bind(variacaoId, -qtd, `Venda no site ${nsu}`, nsu),
    );
  }
  return { comandos, taxa, pecasBaixadas: [...porVariacao.values()].reduce((s, q) => s + q, 0) };
}

/** Cancela (ou estorna) e devolve ao estoque o que a venda tinha baixado. */
async function planoDeCancelamento(db: D1Database, pedido: PedidoAtual, nsu: string, novoPagamento: "cancelado" | "estornado", motivo: string) {
  const { results: baixas } = await db
    .prepare("SELECT variacao_id, SUM(qtd) AS qtd FROM movimentos_estoque WHERE pedido_id = ? GROUP BY variacao_id HAVING SUM(qtd) < 0")
    .bind(pedido.id)
    .all<{ variacao_id: number; qtd: number }>();
  const comandos: D1PreparedStatement[] = [
    db
      .prepare(
        `UPDATE pedidos SET status_pagamento = ?, status_logistica = 'cancelado', cancelado_em = ${AGORA}, atualizado_em = ${AGORA},
           observacoes = TRIM(COALESCE(observacoes, '') || ' ' || ?) WHERE id = ?`,
      )
      .bind(novoPagamento, motivo, pedido.id),
    db.prepare("UPDATE pagamentos SET status = ? WHERE pedido_id = ? AND status IN ('aguardando', 'pago')").bind(novoPagamento, pedido.id),
  ];
  for (const b of baixas) {
    comandos.push(db.prepare("UPDATE variacoes SET estoque = estoque + ? WHERE id = ? AND estoque IS NOT NULL").bind(-b.qtd, b.variacao_id));
    comandos.push(
      db
        .prepare("INSERT INTO movimentos_estoque (variacao_id, tipo, qtd, motivo, pedido_id, criado_por) VALUES (?, 'cancelamento', ?, ?, ?, 'site')")
        .bind(b.variacao_id, -b.qtd, `${motivo} ${nsu}`, pedido.id),
    );
  }
  return { comandos, devolvidas: baixas.reduce((s, b) => s - b.qtd, 0) };
}

const ACAO: Record<TipoEvento, string> = {
  "pedido.criado": "site.pedido_criado",
  "pedido.pago": "site.pedido_pago",
  "pedido.estornado": "site.pedido_estornado",
  "pedido.cancelado": "site.pedido_cancelado",
};

/**
 * Processa um evento do site. Concorrência otimista: o 1º comando do batch grava o evento e
 * confere que o pedido ainda está na situação lida; se mudou no meio (ou o evento já foi
 * processado por outra chamada), o batch inteiro é desfeito e a leitura recomeça.
 */
export async function processarEvento(db: D1Database, ev: EventoSite): Promise<ResultadoEvento> {
  const nsu = ev.pedido.order_nsu;
  const payload = JSON.stringify(ev);
  let ultimoErro: unknown = null;

  for (let tentativa = 0; tentativa < 4; tentativa++) {
    const registrado = await db.prepare("SELECT processado_em FROM eventos_integracao WHERE id = ?").bind(ev.id).first<{ processado_em: string | null }>();
    const pedidoId = async () => db.prepare("SELECT id FROM pedidos WHERE order_nsu = ?").bind(nsu).first<number>("id");
    if (registrado?.processado_em) return { resultado: "repetido", mensagem: "Evento já recebido antes.", pedido_id: await pedidoId() };

    const pedido = await db.prepare("SELECT id, origem, total_centavos, status_pagamento, status_logistica FROM pedidos WHERE order_nsu = ?").bind(nsu).first<PedidoAtual>();
    if (pedido && pedido.origem !== "site") throw new EventoRecusado(`O pedido ${nsu} existe no painel, mas não é do site.`);
    const estado = pedido?.status_pagamento ?? "inexistente";

    // 1º comando: grava o evento só se o pedido ainda está como lido (senão payload NULL derruba o batch).
    const situacaoAgora = "COALESCE((SELECT status_pagamento FROM pedidos WHERE order_nsu = ?), 'inexistente')";
    const trava = registrado
      ? db
          .prepare(
            `UPDATE eventos_integracao SET processado_em = ${AGORA}, erro = NULL,
               payload = CASE WHEN processado_em IS NULL AND ${situacaoAgora} = ? THEN ? ELSE NULL END WHERE id = ?`,
          )
          .bind(nsu, estado, payload, ev.id)
      : db
          .prepare(
            `INSERT INTO eventos_integracao (id, tipo, order_nsu, payload, processado_em)
             VALUES (?, ?, ?, CASE WHEN ${situacaoAgora} = ? THEN ? ELSE NULL END, ${AGORA})`,
          )
          .bind(ev.id, ev.tipo, nsu, nsu, estado, payload);

    const comandos: D1PreparedStatement[] = [];
    // Total que vale: o do evento (no "pago", o valor que a cliente pagou) ou o que já estava no pedido.
    const total = ev.pedido.total_centavos ?? pedido?.total_centavos ?? 0;
    const depois: Record<string, unknown> = { evento: ev.id, order_nsu: nsu, total_centavos: total };
    let mensagem = "";
    let ignorar: string | null = null;

    let estoque: ItemParaEstoque[] = [];
    if (!pedido && (ev.tipo === "pedido.criado" || ev.tipo === "pedido.pago")) {
      if (!ev.pedido.itens) throw new PedidoDesconhecido(`O pedido ${nsu} ainda não chegou ao painel: mande o pedido.criado antes.`);
      const criacao = await planoDeCriacao(db, ev as EventoCompleto);
      comandos.push(...criacao.comandos);
      estoque = criacao.estoque;
      depois.criado = true;
      depois.cliente_nova = criacao.clienteNova;
      if (criacao.semTamanho) depois.itens_sem_tamanho = criacao.semTamanho;
      mensagem = "Pedido do site criado, esperando pagamento.";
    } else if (pedido && (ev.tipo === "pedido.pago")) {
      const { results } = await db
        .prepare("SELECT i.variacao_id, i.qtd, v.estoque IS NOT NULL AS contado FROM pedido_itens i LEFT JOIN variacoes v ON v.id = i.variacao_id WHERE i.pedido_id = ?")
        .bind(pedido.id)
        .all<{ variacao_id: number | null; qtd: number; contado: number }>();
      estoque = results.map((r) => ({ variacao_id: r.variacao_id, qtd: r.qtd, contado: !!r.contado }));
    }

    switch (ev.tipo) {
      case "pedido.criado":
        if (pedido) ignorar = "O pedido já estava no painel.";
        break;
      case "pedido.pago":
        if (estado === "pago") ignorar = "O pedido já estava pago.";
        else if (estado === "estornado") ignorar = "O pedido já foi estornado; pagamento não reaberto.";
        else {
          const pg = await planoDePagamento(db, ev, total, estoque, estado === "cancelado");
          comandos.push(...pg.comandos);
          depois.metodo = ev.pedido.pagamento?.metodo ?? "pix";
          depois.taxa_centavos = pg.taxa;
          depois.pecas_baixadas = pg.pecasBaixadas;
          if (estado === "cancelado") depois.reaberto = true;
          mensagem = estado === "cancelado" ? "Pagamento chegou depois do cancelamento: pedido reaberto como pago." : "Pedido do site pago.";
        }
        break;
      case "pedido.estornado":
      case "pedido.cancelado": {
        if (!pedido) {
          ignorar = "Pedido não encontrado no painel.";
          break;
        }
        if (estado !== "aguardando" && estado !== "pago") {
          ignorar = "O pedido já estava cancelado ou estornado.";
          break;
        }
        const novo = estado === "pago" ? "estornado" : "cancelado";
        const motivo = novo === "estornado" ? "Estornado pela InfinitePay." : "Pagamento cancelado no site.";
        const c = await planoDeCancelamento(db, pedido, nsu, novo, motivo);
        comandos.push(...c.comandos);
        depois.status_pagamento = novo;
        depois.pecas_devolvidas = c.devolvidas;
        mensagem = novo === "estornado" ? "Pedido do site estornado." : "Pedido do site cancelado.";
        break;
      }
    }

    const lote: D1PreparedStatement[] = [trava];
    if (!ignorar) {
      lote.push(
        ...comandos,
        db
          .prepare(
            `INSERT INTO auditoria (usuario_email, acao, entidade, entidade_id, antes, depois)
             VALUES ('site', ?, 'pedido', CAST((SELECT id FROM pedidos WHERE order_nsu = ?) AS TEXT), ?, ?)`,
          )
          .bind(ACAO[ev.tipo], nsu, JSON.stringify(pedido ? { status_pagamento: pedido.status_pagamento, status_logistica: pedido.status_logistica } : null), JSON.stringify(depois)),
      );
    }
    try {
      await db.batch(lote);
      return ignorar
        ? { resultado: "ignorado", mensagem: ignorar, pedido_id: pedido?.id ?? null }
        : { resultado: "feito", mensagem, pedido_id: await pedidoId() };
    } catch (e) {
      ultimoErro = e; // outra chamada mexeu no mesmo pedido (ou gravou o mesmo evento): lê de novo
    }
  }
  throw ultimoErro instanceof Error ? ultimoErro : new Error("Não foi possível gravar o evento.");
}

/** Guarda o erro para a dona (e o suporte) verem; o site vai mandar o evento de novo. */
export async function registrarFalha(db: D1Database, ev: EventoSite, erro: string) {
  await db
    .prepare(
      `INSERT INTO eventos_integracao (id, tipo, order_nsu, payload, erro) VALUES (?, ?, ?, ?, ?)
       ON CONFLICT (id) DO UPDATE SET erro = excluded.erro WHERE eventos_integracao.processado_em IS NULL`,
    )
    .bind(ev.id, ev.tipo, ev.pedido.order_nsu, JSON.stringify(ev), erro.slice(0, 500))
    .run();
}
