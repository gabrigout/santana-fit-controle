// API de vendas manuais, pedidos, clientes, entregas e lançamentos (fase F2).
import { Hono } from "hono";
import { zValidator } from "@hono/zod-validator";
import { z, type ZodType } from "zod";
import { auditar, criarComAuditoria, gravarComAuditoria, ID_RECEM_CRIADO } from "../auditoria";
import type { Contexto } from "../tipos";
import { hojeBelem, mesAtualBelem, mesValido } from "../../compartilhado/datas";
import { calcularVenda, normalizarWhatsapp, numeroDoPedido, type LinhaVenda, type StatusLogistica } from "../../compartilhado/venda";
import type { Bairro, Cliente, DadosVenda, Lancamento, PedidoDetalhe, PedidoResumo } from "../../compartilhado/pedidos";
import type { ErroApi } from "../../compartilhado/tipos";
import { calcularTaxa } from "../../compartilhado/financeiro";
import type { Promocao } from "../../compartilhado/promocoes";
import { taxasDaLoja } from "./financeiro";
import { NAO_CONCLUIDO, PEDIDO_VALIDO } from "../consultas";

const vendas = new Hono<Contexto>();
const AGORA = "strftime('%Y-%m-%dT%H:%M:%fZ', 'now')";

function corpo<T extends ZodType>(esquema: T) {
  return zValidator("json", esquema, (r, c) => {
    if (!r.success) return c.json<ErroApi>({ erro: r.error.issues[0]?.message ?? "Dados inválidos." }, 400);
  });
}
const erro = (c: { json: (b: ErroApi, s: 400 | 404 | 409) => Response }, status: 400 | 404 | 409, msg: string) => c.json({ erro: msg }, status);

const textoOpcional = (max: number) =>
  z.string().trim().max(max, `Use até ${max} letras.`).transform((v) => (v === "" ? null : v)).nullable().optional();

// ---------- Dados para a tela de venda ----------

async function regrasDaVenda(db: D1Database) {
  const { results } = await db
    .prepare("SELECT chave, valor FROM configuracoes WHERE chave IN ('atacado_minimo', 'acrescimo_cartao')")
    .all<{ chave: string; valor: string }>();
  const cfg = new Map(results.map((r) => [r.chave, JSON.parse(r.valor)]));
  return {
    atacadoMinimo: Number(cfg.get("atacado_minimo") ?? 3),
    acrescimoCartao: (cfg.get("acrescimo_cartao") as { credito: number; debito: number }) ?? { credito: 1000, debito: 500 },
  };
}

vendas.get("/venda/dados", async (c) => {
  const db = c.env.DB;
  const [produtos, variacoes, bairros] = await db.batch([
    db.prepare(
      `SELECT id, nome, categoria, preco_centavos, atacado_centavos, custo_centavos,
              (SELECT caminho FROM fotos f WHERE f.produto_id = p.id ORDER BY f.ordem, f.id LIMIT 1) AS foto
       FROM produtos p WHERE ativo = 1 ORDER BY ordem, nome`,
    ),
    db.prepare("SELECT id, produto_id, tamanho, cor, estoque FROM variacoes WHERE ativo = 1 ORDER BY produto_id, ordem, id"),
    db.prepare("SELECT id, nome, regiao, frete_centavos, km FROM bairros WHERE ativo = 1 ORDER BY nome"),
  ]);
  const porProduto = new Map<string, DadosVenda["produtos"][number]["variacoes"]>();
  for (const v of variacoes!.results as (DadosVenda["produtos"][number]["variacoes"][number] & { produto_id: string })[]) {
    const { produto_id, ...resto } = v;
    porProduto.set(produto_id, [...(porProduto.get(produto_id) ?? []), resto]);
  }
  return c.json({
    produtos: (produtos!.results as Omit<DadosVenda["produtos"][number], "variacoes">[]).map((p) => ({ ...p, variacoes: porProduto.get(p.id) ?? [] })),
    bairros: bairros!.results as Bairro[],
    regras: await regrasDaVenda(db),
    promocoes: (
      await db
        .prepare("SELECT id, nome, tipo, alvo_tipo, alvo, valor, inicio, fim, ativa FROM promocoes WHERE ativa = 1 AND inicio <= ? AND fim >= ? ORDER BY id")
        .bind(hojeBelem(), hojeBelem())
        .all<Promocao>()
    ).results,
    hoje: hojeBelem(),
  } satisfies DadosVenda);
});

// ---------- Clientes ----------

const SELECT_CLIENTE = `
  SELECT c.id, c.nome, c.whatsapp, c.bairro_id, b.nome AS bairro, b.regiao, c.endereco, c.numero, c.complemento,
         c.referencia, c.aniversario, c.observacoes,
         COUNT(p.id) AS pedidos, COALESCE(SUM(p.total_centavos), 0) AS total_centavos,
         MAX(p.data_venda) AS ultima_compra, COALESCE(SUM(p.preco_tipo = 'atacado'), 0) AS atacado
  FROM clientes c
  LEFT JOIN bairros b ON b.id = c.bairro_id
  LEFT JOIN pedidos p ON p.cliente_id = c.id AND p.${PEDIDO_VALIDO}`;

vendas.get("/clientes", async (c) => {
  const busca = (c.req.query("busca") ?? "").trim();
  const digitos = busca.replace(/\D/g, "");
  const db = c.env.DB;
  const filtro = busca ? `WHERE c.nome LIKE ?1 ${digitos.length >= 4 ? "OR c.whatsapp LIKE ?2" : ""}` : "";
  const st = db.prepare(`${SELECT_CLIENTE} ${filtro} GROUP BY c.id ORDER BY ultima_compra IS NULL, ultima_compra DESC, c.nome LIMIT 200`);
  const { results } = await (busca ? st.bind(`%${busca}%`, `%${digitos}%`) : st).all<Cliente>();
  return c.json(results);
});

vendas.get("/clientes/:id", async (c) => {
  const id = Number(c.req.param("id"));
  const db = c.env.DB;
  const cliente = await db.prepare(`${SELECT_CLIENTE} WHERE c.id = ? GROUP BY c.id`).bind(id).first<Cliente>();
  if (!cliente) return erro(c, 404, "Cliente não encontrada.");
  const { results } = await db.prepare(`${SELECT_PEDIDO} WHERE p.cliente_id = ? GROUP BY p.id ORDER BY p.data_venda DESC, p.id DESC LIMIT 50`).bind(id).all<PedidoResumo>();
  return c.json({ ...cliente, historico: results });
});

const esquemaCliente = z.object({
  nome: z.string().trim().min(2, "Escreva o nome da cliente.").max(80),
  whatsapp: z.string().trim().max(30).optional().nullable(),
  bairro_id: z.number().int().nullable().optional(),
  endereco: textoOpcional(160),
  numero: textoOpcional(20),
  complemento: textoOpcional(80),
  referencia: textoOpcional(120),
  aniversario: z.string().regex(/^(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/, "Aniversário inválido (use dia e mês).").nullable().optional(),
  observacoes: textoOpcional(300),
});

function whatsappDe(texto: string | null | undefined): { ok: true; valor: string | null } | { ok: false } {
  if (!texto || !texto.trim()) return { ok: true, valor: null };
  const n = normalizarWhatsapp(texto);
  return n ? { ok: true, valor: n } : { ok: false };
}

vendas.post("/clientes", corpo(esquemaCliente), async (c) => {
  const d = c.req.valid("json");
  const db = c.env.DB;
  const w = whatsappDe(d.whatsapp);
  if (!w.ok) return erro(c, 400, "WhatsApp inválido. Use o DDD e o número, ex.: (91) 92008-1828.");
  if (w.valor && (await db.prepare("SELECT 1 FROM clientes WHERE whatsapp = ?").bind(w.valor).first())) {
    return erro(c, 409, "Já existe uma cliente com esse WhatsApp.");
  }
  const { id, auditoriaId } = await criarComAuditoria(
    db,
    db
      .prepare("INSERT INTO clientes (nome, whatsapp, bairro_id, endereco, numero, complemento, referencia, aniversario, observacoes) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)")
      .bind(d.nome, w.valor, d.bairro_id ?? null, d.endereco ?? null, d.numero ?? null, d.complemento ?? null, d.referencia ?? null, d.aniversario ?? null, d.observacoes ?? null),
    auditar(db, c.get("usuario").email, "cliente.criou", "cliente", ID_RECEM_CRIADO, null, { nome: d.nome }),
  );
  void auditoriaId; // cadastro de cliente não se desfaz (ela pode já ter pedidos)
  return c.json({ ok: true, auditoria_id: 0, mensagem: `${d.nome} cadastrada.`, id }, 201);
});

vendas.patch("/clientes/:id", corpo(esquemaCliente.partial()), async (c) => {
  const id = Number(c.req.param("id"));
  const d = c.req.valid("json");
  const db = c.env.DB;
  const atual = await db.prepare("SELECT nome, whatsapp, bairro_id, endereco, numero, complemento, referencia, aniversario, observacoes FROM clientes WHERE id = ?").bind(id).first<Record<string, unknown>>();
  if (!atual) return erro(c, 404, "Cliente não encontrada.");
  const novo: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(d)) if (v !== undefined) novo[k] = v;
  if ("whatsapp" in novo) {
    const w = whatsappDe(novo.whatsapp as string | null);
    if (!w.ok) return erro(c, 400, "WhatsApp inválido. Use o DDD e o número, ex.: (91) 92008-1828.");
    novo.whatsapp = w.valor;
    if (w.valor && (await db.prepare("SELECT 1 FROM clientes WHERE whatsapp = ? AND id <> ?").bind(w.valor, id).first())) {
      return erro(c, 409, "Já existe outra cliente com esse WhatsApp.");
    }
  }
  const mudou = Object.keys(novo).filter((k) => novo[k] !== atual[k]);
  if (!mudou.length) return c.json({ ok: true, auditoria_id: 0, mensagem: "Nada mudou." });
  const auditoriaId = await gravarComAuditoria(
    db,
    [db.prepare(`UPDATE clientes SET ${mudou.map((k) => `${k} = ?`).join(", ")}, atualizado_em = ${AGORA} WHERE id = ?`).bind(...mudou.map((k) => novo[k]), id)],
    auditar(db, c.get("usuario").email, "cliente.alterou", "cliente", id, Object.fromEntries(mudou.map((k) => [k, atual[k]])), Object.fromEntries(mudou.map((k) => [k, novo[k]]))),
  );
  return c.json({ ok: true, auditoria_id: auditoriaId, mensagem: "Cliente salva." });
});

// ---------- Nova venda ----------

const esquemaVenda = z.object({
  data: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Data inválida.").optional(),
  origem: z.enum(["loja", "whatsapp", "instagram"]),
  cliente: z
    .union([
      z.object({ id: z.number().int() }),
      z.object({ nome: z.string().trim().min(2, "Escreva o nome da cliente.").max(80), whatsapp: z.string().trim().max(30).optional().nullable() }),
    ])
    .nullable(),
  linhas: z
    .array(
      z.object({
        variacao_id: z.number().int(),
        qtd: z.number().int().min(1, "Quantidade inválida.").max(200, "Quantidade alta demais."),
        unit_manual_centavos: z.number().int().min(0).max(1_000_000).nullable().optional(),
        motivo: textoOpcional(120),
      }),
    )
    .min(1, "Escolha pelo menos um produto.")
    .max(60, "Itens demais numa venda só."),
  desconto_centavos: z.number().int().min(0).default(0),
  pagamento: z.enum(["pix", "dinheiro", "credito", "debito"]),
  pago: z.boolean(),
  entrega: z.object({
    tipo: z.enum(["levou", "retirada", "entrega"]),
    bairro_id: z.number().int().nullable().optional(),
    frete_manual_centavos: z.number().int().min(0).max(100_000).nullable().optional(),
    endereco: textoOpcional(160),
    numero: textoOpcional(20),
    complemento: textoOpcional(80),
    referencia: textoOpcional(120),
  }),
  observacoes: textoOpcional(300),
  confirmar_estoque: z.boolean().optional(),
});

interface VariacaoVenda {
  id: number;
  tamanho: string;
  cor: string;
  estoque: number | null;
  produto_id: string;
  nome: string;
  preco_centavos: number;
  atacado_centavos: number | null;
  custo_centavos: number | null;
}

vendas.post("/vendas", corpo(esquemaVenda), async (c) => {
  const d = c.req.valid("json");
  const db = c.env.DB;
  const usuario = c.get("usuario").email;
  const dataVenda = d.data ?? hojeBelem();
  if (dataVenda > hojeBelem()) return erro(c, 400, "A data da venda não pode ser no futuro.");

  // Produtos e tamanhos (sempre do banco: o navegador não define preço).
  const ids = [...new Set(d.linhas.map((l) => l.variacao_id))];
  const { results: vars } = await db
    .prepare(
      `SELECT v.id, v.tamanho, v.cor, v.estoque, p.id AS produto_id, p.nome, p.preco_centavos, p.atacado_centavos, p.custo_centavos
       FROM variacoes v JOIN produtos p ON p.id = v.produto_id
       WHERE v.ativo = 1 AND p.ativo = 1 AND v.id IN (${ids.map(() => "?").join(",")})`,
    )
    .bind(...ids)
    .all<VariacaoVenda>();
  const porId = new Map(vars.map((v) => [v.id, v]));
  const faltando = d.linhas.find((l) => !porId.has(l.variacao_id));
  if (faltando) return erro(c, 400, "Um dos produtos não está mais à venda. Atualize a tela e tente de novo.");

  // Frete
  let frete = 0;
  let bairro: Bairro | null = null;
  if (d.entrega.tipo === "entrega") {
    if (d.entrega.bairro_id) {
      bairro = await db.prepare("SELECT id, nome, regiao, frete_centavos, km FROM bairros WHERE id = ?").bind(d.entrega.bairro_id).first<Bairro>();
      if (!bairro) return erro(c, 400, "Bairro não encontrado.");
    }
    if (d.entrega.frete_manual_centavos != null) frete = d.entrega.frete_manual_centavos;
    else if (bairro?.frete_centavos != null) frete = bairro.frete_centavos;
    else return erro(c, 400, bairro ? `O frete para ${bairro.nome} é a combinar: digite o valor.` : "Escolha o bairro ou digite o valor do frete.");
  }

  const regras = await regrasDaVenda(db);
  const linhas: LinhaVenda[] = d.linhas.map((l) => {
    const v = porId.get(l.variacao_id)!;
    return {
      produto: { id: v.produto_id, nome: v.nome, preco_centavos: v.preco_centavos, atacado_centavos: v.atacado_centavos, custo_centavos: v.custo_centavos },
      variacao: { id: v.id, tamanho: v.tamanho, cor: v.cor },
      qtd: l.qtd,
      unitManual: l.unit_manual_centavos ?? null,
    };
  });
  const venda = calcularVenda(linhas, { desconto: d.desconto_centavos, pagamento: d.pagamento, frete }, regras);
  // Taxa da maquininha do dia: fica guardada na venda (mudar a taxa depois não muda vendas antigas).
  const taxa = calcularTaxa(venda.total, d.pagamento, await taxasDaLoja(db));
  const semMotivo = venda.itens.findIndex((it, i) => it.ajustado && !d.linhas[i]!.motivo);
  if (semMotivo >= 0) return erro(c, 400, `Diga o motivo do preço mudado em ${venda.itens[semMotivo]!.nome}.`);

  // Estoque: avisa quando a venda passa do que está registrado (a dona pode confirmar).
  const pedidoPorVariacao = new Map<number, number>();
  for (const l of d.linhas) pedidoPorVariacao.set(l.variacao_id, (pedidoPorVariacao.get(l.variacao_id) ?? 0) + l.qtd);
  const curtos = [...pedidoPorVariacao.entries()]
    .map(([id, qtd]) => ({ v: porId.get(id)!, qtd }))
    .filter(({ v, qtd }) => v.estoque !== null && v.estoque < qtd)
    .map(({ v, qtd }) => ({ variacao_id: v.id, nome: v.nome, variacao: v.tamanho, tem: v.estoque as number, pediu: qtd }));
  if (curtos.length && !d.confirmar_estoque) {
    const lista = curtos.map((x) => `${x.nome}${x.variacao ? ` (${x.variacao})` : ""}: só tem ${Math.max(0, x.tem)}`).join("; ");
    return c.json({ erro: `Estoque registrado menor que a venda. ${lista}. Confirme se a peça está aí.`, estoque_curto: curtos }, 409);
  }

  // Cliente
  const mudancas: D1PreparedStatement[] = [];
  let clienteSql = "NULL";
  const clienteParams: unknown[] = [];
  let clienteNovo = false;
  if (d.cliente && "id" in d.cliente) {
    if (!(await db.prepare("SELECT 1 FROM clientes WHERE id = ?").bind(d.cliente.id).first())) return erro(c, 400, "Cliente não encontrada.");
    clienteSql = "?";
    clienteParams.push(d.cliente.id);
  } else if (d.cliente) {
    const w = whatsappDe(d.cliente.whatsapp);
    if (!w.ok) return erro(c, 400, "WhatsApp da cliente inválido. Use o DDD e o número.");
    const existente = w.valor ? await db.prepare("SELECT id FROM clientes WHERE whatsapp = ?").bind(w.valor).first<number>("id") : null;
    if (existente) {
      clienteSql = "?";
      clienteParams.push(existente);
    } else {
      mudancas.push(
        db
          .prepare("INSERT INTO clientes (nome, whatsapp, bairro_id, endereco, numero, complemento, referencia) VALUES (?, ?, ?, ?, ?, ?, ?)")
          .bind(d.cliente.nome, w.valor, bairro?.id ?? null, d.entrega.endereco ?? null, d.entrega.numero ?? null, d.entrega.complemento ?? null, d.entrega.referencia ?? null),
      );
      clienteSql = "last_insert_rowid()";
      clienteNovo = true;
    }
  }

  // Pedido
  const nsu = numeroDoPedido(dataVenda, crypto.randomUUID().replace(/-/g, ""));
  const pedidoId = "(SELECT id FROM pedidos WHERE order_nsu = ?)";
  const levou = d.entrega.tipo === "levou";
  const entregaTipo = d.entrega.tipo === "entrega" ? "entrega" : "retirada";
  mudancas.push(
    db
      .prepare(
        `INSERT INTO pedidos (order_nsu, origem, cliente_id, data_venda, status_pagamento, status_logistica, preco_tipo,
           subtotal_centavos, desconto_centavos, acrescimo_centavos, frete_centavos, total_centavos, taxa_pagamento_centavos,
           entrega_tipo, bairro_id, regiao, bairro, endereco, numero, complemento, referencia, observacoes, criado_por, pago_em, entregue_em)
         VALUES (?, ?, ${clienteSql}, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ${d.pago ? AGORA : "NULL"}, ${levou ? AGORA : "NULL"})`,
      )
      .bind(
        nsu, d.origem, ...clienteParams, dataVenda, d.pago ? "pago" : "aguardando", levou ? "retirado" : "novo", venda.atacado ? "atacado" : "varejo",
        venda.subtotal, venda.desconto, venda.acrescimo, venda.frete, venda.total, taxa,
        entregaTipo, bairro?.id ?? null, bairro?.regiao ?? null, bairro?.nome ?? null,
        d.entrega.tipo === "entrega" ? (d.entrega.endereco ?? null) : null, d.entrega.tipo === "entrega" ? (d.entrega.numero ?? null) : null,
        d.entrega.tipo === "entrega" ? (d.entrega.complemento ?? null) : null, d.entrega.tipo === "entrega" ? (d.entrega.referencia ?? null) : null,
        d.observacoes ?? null, usuario,
      ),
  );
  venda.itens.forEach((it, i) => {
    const v = porId.get(it.variacaoId)!;
    mudancas.push(
      db
        .prepare(
          `INSERT INTO pedido_itens (pedido_id, produto_id, variacao_id, nome_snapshot, variacao_snapshot, qtd, unit_centavos, ajuste_motivo, custo_unit_centavos)
           VALUES (${pedidoId}, ?, ?, ?, ?, ?, ?, ?, ?)`,
        )
        .bind(nsu, it.produtoId, it.variacaoId, it.nome, it.variacao || null, it.qtd, it.unit, it.ajustado ? (d.linhas[i]!.motivo ?? null) : null, v.custo_centavos),
    );
  });
  mudancas.push(
    db
      .prepare(
        `INSERT INTO pagamentos (pedido_id, metodo, canal, valor_bruto_centavos, taxa_centavos, valor_liquido_centavos, status, pago_em)
         VALUES (${pedidoId}, ?, 'loja', ?, ?, ?, ?, ${d.pago ? AGORA : "NULL"})`,
      )
      .bind(nsu, d.pagamento, venda.total, taxa, venda.total - taxa, d.pago ? "pago" : "aguardando"),
  );
  if (d.entrega.tipo === "entrega") mudancas.push(db.prepare(`INSERT INTO entregas (pedido_id) VALUES (${pedidoId})`).bind(nsu));

  // Baixa do estoque: só nos tamanhos já contados (os "não contados" não têm saldo para baixar).
  for (const [variacaoId, qtd] of pedidoPorVariacao) {
    if (porId.get(variacaoId)!.estoque === null) continue;
    mudancas.push(db.prepare("UPDATE variacoes SET estoque = estoque - ? WHERE id = ?").bind(qtd, variacaoId));
    mudancas.push(
      db
        .prepare(`INSERT INTO movimentos_estoque (variacao_id, tipo, qtd, motivo, pedido_id, criado_por) VALUES (?, 'venda', ?, ?, ${pedidoId}, ?)`)
        .bind(variacaoId, -qtd, `Venda ${nsu}`, nsu, usuario),
    );
  }

  await gravarComAuditoria(
    db,
    mudancas,
    db
      .prepare(`INSERT INTO auditoria (usuario_email, acao, entidade, entidade_id, antes, depois) VALUES (?, 'pedido.criou', 'pedido', CAST(${pedidoId} AS TEXT), NULL, ?)`)
      .bind(usuario, nsu, JSON.stringify({ order_nsu: nsu, total_centavos: venda.total, pecas: venda.pecas, cliente_novo: clienteNovo })),
  );
  const id = await db.prepare("SELECT id FROM pedidos WHERE order_nsu = ?").bind(nsu).first<number>("id");
  return c.json({ ok: true, auditoria_id: 0, id, order_nsu: nsu, total_centavos: venda.total, mensagem: "Venda salva." }, 201);
});

// ---------- Pedidos ----------

const SELECT_PEDIDO = `
  SELECT p.id, p.order_nsu, p.origem, p.data_venda, p.status_pagamento, p.status_logistica, p.entrega_tipo, p.regiao, p.bairro,
         p.total_centavos, p.frete_centavos, p.cliente_id, c.nome AS cliente_nome, c.whatsapp AS cliente_whatsapp,
         (SELECT metodo FROM pagamentos g WHERE g.pedido_id = p.id ORDER BY g.id DESC LIMIT 1) AS metodo,
         COALESCE(GROUP_CONCAT(i.qtd || '× ' || i.nome_snapshot || COALESCE(' (' || NULLIF(NULLIF(i.variacao_snapshot, 'Único'), '') || ')', ''), ', '), '') AS itens,
         COALESCE(SUM(i.qtd), 0) AS pecas, p.criado_em
  FROM pedidos p
  LEFT JOIN clientes c ON c.id = p.cliente_id
  LEFT JOIN pedido_itens i ON i.pedido_id = p.id`;

vendas.get("/pedidos", async (c) => {
  const situacao = c.req.query("situacao") ?? "andamento";
  const mes = c.req.query("mes");
  const db = c.env.DB;
  let filtro: string;
  const params: unknown[] = [];
  if (situacao === "andamento") {
    filtro = `WHERE p.status_logistica <> 'cancelado' AND p.${PEDIDO_VALIDO}
              AND (p.status_logistica NOT IN ('entregue', 'retirado') OR p.status_pagamento = 'aguardando')`;
  } else if (situacao === "nao_concluidos") {
    filtro = `WHERE p.${NAO_CONCLUIDO}`;
  } else {
    const m = mes && mesValido(mes) ? mes : mesAtualBelem();
    filtro = "WHERE substr(p.data_venda, 1, 7) = ?";
    params.push(m);
  }
  const ordem = situacao === "andamento" ? "p.data_venda, p.id" : "p.data_venda DESC, p.id DESC";
  // "nao_concluidos" também vem do mais novo para o mais antigo.
  const { results } = await db.prepare(`${SELECT_PEDIDO} ${filtro} GROUP BY p.id ORDER BY ${ordem} LIMIT 500`).bind(...params).all<PedidoResumo>();
  return c.json(results);
});

vendas.get("/pedidos/:id", async (c) => {
  const id = Number(c.req.param("id"));
  const db = c.env.DB;
  const [resumo, detalhe, itens, entrega, historico, pagamento] = await db.batch([
    db.prepare(`${SELECT_PEDIDO} WHERE p.id = ? GROUP BY p.id`).bind(id),
    db
      .prepare(
        `SELECT preco_tipo, subtotal_centavos, desconto_centavos, acrescimo_centavos, taxa_pagamento_centavos, endereco, numero, complemento,
                referencia, cep, observacoes, criado_por, pago_em, entregue_em, cancelado_em FROM pedidos WHERE id = ?`,
      )
      .bind(id),
    db.prepare("SELECT id, produto_id, nome_snapshot, variacao_snapshot, qtd, unit_centavos, ajuste_motivo FROM pedido_itens WHERE pedido_id = ? ORDER BY id").bind(id),
    db.prepare("SELECT motoboy, custo_motoboy_centavos, saiu_em, entregue_em FROM entregas WHERE pedido_id = ?").bind(id),
    db.prepare("SELECT acao, usuario_email, em, depois FROM auditoria WHERE entidade = 'pedido' AND entidade_id = ? ORDER BY id").bind(String(id)),
    db.prepare("SELECT canal, parcelas, transaction_nsu, comprovante_url FROM pagamentos WHERE pedido_id = ? ORDER BY id DESC LIMIT 1").bind(id),
  ]);
  const r = resumo!.results[0] as PedidoResumo | undefined;
  if (!r) return erro(c, 404, "Pedido não encontrado.");
  return c.json({
    ...r,
    ...(detalhe!.results[0] as object),
    itens_lista: itens!.results,
    entrega: (entrega!.results[0] as PedidoDetalhe["entrega"]) ?? null,
    historico: historico!.results,
    pagamento: (pagamento!.results[0] as PedidoDetalhe["pagamento"]) ?? null,
  } as PedidoDetalhe);
});

vendas.post(
  "/pedidos/:id/status",
  corpo(z.object({ logistica: z.enum(["novo", "separando", "pronto", "saiu_entrega", "entregue", "retirado"]).optional(), pago: z.literal(true).optional() })),
  async (c) => {
    const id = Number(c.req.param("id"));
    const d = c.req.valid("json");
    const db = c.env.DB;
    const p = await db.prepare("SELECT order_nsu, origem, status_logistica, status_pagamento, entrega_tipo, pago_em, entregue_em FROM pedidos WHERE id = ?").bind(id).first<{ order_nsu: string; origem: string; status_logistica: StatusLogistica; status_pagamento: string; entrega_tipo: string; pago_em: string | null; entregue_em: string | null }>();
    if (!p) return erro(c, 404, "Pedido não encontrado.");
    if (p.status_logistica === "cancelado") return erro(c, 409, "Pedido cancelado não muda mais.");
    const mudancas: D1PreparedStatement[] = [];
    const antes: Record<string, unknown> = {};
    const depois: Record<string, unknown> = {};
    let mensagem = "Salvo.";
    if (d.logistica && d.logistica !== p.status_logistica) {
      if (d.logistica === "saiu_entrega" && p.entrega_tipo !== "entrega") return erro(c, 400, "Este pedido é para retirar na loja.");
      if (d.logistica === "retirado" && p.entrega_tipo === "entrega") return erro(c, 400, "Este pedido é de entrega.");
      const fim = d.logistica === "entregue" || d.logistica === "retirado";
      antes.status_logistica = p.status_logistica;
      antes.entregue_em = p.entregue_em;
      depois.status_logistica = d.logistica;
      mudancas.push(db.prepare(`UPDATE pedidos SET status_logistica = ?, entregue_em = ${fim ? AGORA : "NULL"}, atualizado_em = ${AGORA} WHERE id = ?`).bind(d.logistica, id));
      if (p.entrega_tipo === "entrega") {
        if (d.logistica === "saiu_entrega") mudancas.push(db.prepare(`UPDATE entregas SET saiu_em = ${AGORA} WHERE pedido_id = ?`).bind(id));
        if (d.logistica === "entregue") mudancas.push(db.prepare(`UPDATE entregas SET entregue_em = ${AGORA} WHERE pedido_id = ?`).bind(id));
      }
      mensagem = { novo: "Voltou para separar.", separando: "Separando.", pronto: "Pronto.", saiu_entrega: "Saiu para entrega.", entregue: "Entregue.", retirado: "Cliente retirou." }[d.logistica];
    }
    if (d.pago && p.status_pagamento !== "pago") {
      antes.status_pagamento = p.status_pagamento;
      antes.pago_em = p.pago_em;
      depois.status_pagamento = "pago";
      mudancas.push(db.prepare(`UPDATE pedidos SET status_pagamento = 'pago', pago_em = ${AGORA}, atualizado_em = ${AGORA} WHERE id = ?`).bind(id));
      mudancas.push(db.prepare(`UPDATE pagamentos SET status = 'pago', pago_em = ${AGORA} WHERE pedido_id = ?`).bind(id));
      // Pedido do site só baixa o estoque quando é pago (ex.: a cliente pagou por Pix direto no WhatsApp).
      if (p.origem === "site" && !(await db.prepare("SELECT 1 FROM movimentos_estoque WHERE pedido_id = ? AND tipo = 'venda'").bind(id).first())) {
        const { results: baixar } = await db
          .prepare(
            `SELECT i.variacao_id, SUM(i.qtd) AS qtd FROM pedido_itens i JOIN variacoes v ON v.id = i.variacao_id
             WHERE i.pedido_id = ? AND v.estoque IS NOT NULL GROUP BY i.variacao_id`,
          )
          .bind(id)
          .all<{ variacao_id: number; qtd: number }>();
        for (const b of baixar) {
          mudancas.push(db.prepare("UPDATE variacoes SET estoque = estoque - ? WHERE id = ?").bind(b.qtd, b.variacao_id));
          mudancas.push(
            db
              .prepare("INSERT INTO movimentos_estoque (variacao_id, tipo, qtd, motivo, pedido_id, criado_por) VALUES (?, 'venda', ?, ?, ?, ?)")
              .bind(b.variacao_id, -b.qtd, `Venda no site ${p.order_nsu} (pagamento confirmado no painel)`, id, c.get("usuario").email),
          );
        }
        if (baixar.length) depois.estoque_baixado = true;
      }
      mensagem = Object.keys(depois).length > 1 ? `${mensagem} Pagamento recebido.` : "Pagamento recebido.";
    }
    if (!mudancas.length) return c.json({ ok: true, auditoria_id: 0, mensagem: "Nada mudou." });
    const auditoriaId = await gravarComAuditoria(db, mudancas, auditar(db, c.get("usuario").email, "pedido.alterou", "pedido", id, antes, depois));
    return c.json({ ok: true, auditoria_id: auditoriaId, mensagem });
  },
);

vendas.post("/pedidos/:id/cancelar", corpo(z.object({ motivo: z.string().trim().min(3, "Diga o motivo do cancelamento.").max(200) })), async (c) => {
  const id = Number(c.req.param("id"));
  const { motivo } = c.req.valid("json");
  const db = c.env.DB;
  const usuario = c.get("usuario").email;
  const p = await db.prepare("SELECT order_nsu, status_logistica, status_pagamento FROM pedidos WHERE id = ?").bind(id).first<{ order_nsu: string; status_logistica: string; status_pagamento: string }>();
  if (!p) return erro(c, 404, "Pedido não encontrado.");
  if (p.status_logistica === "cancelado") return erro(c, 409, "Este pedido já foi cancelado.");
  const novoPagamento = p.status_pagamento === "pago" ? "estornado" : "cancelado";
  // Devolve ao estoque o que a venda baixou (os movimentos de venda deste pedido).
  const { results: baixas } = await db
    .prepare("SELECT variacao_id, SUM(qtd) AS qtd FROM movimentos_estoque WHERE pedido_id = ? GROUP BY variacao_id HAVING SUM(qtd) < 0")
    .bind(id)
    .all<{ variacao_id: number; qtd: number }>();
  const mudancas: D1PreparedStatement[] = [
    db.prepare(`UPDATE pedidos SET status_logistica = 'cancelado', status_pagamento = ?, cancelado_em = ${AGORA}, atualizado_em = ${AGORA}, observacoes = TRIM(COALESCE(observacoes, '') || ' Cancelado: ' || ?) WHERE id = ?`).bind(novoPagamento, motivo, id),
    db.prepare("UPDATE pagamentos SET status = ? WHERE pedido_id = ?").bind(novoPagamento, id),
  ];
  for (const b of baixas) {
    mudancas.push(db.prepare("UPDATE variacoes SET estoque = estoque + ? WHERE id = ? AND estoque IS NOT NULL").bind(-b.qtd, b.variacao_id));
    mudancas.push(
      db.prepare("INSERT INTO movimentos_estoque (variacao_id, tipo, qtd, motivo, pedido_id, criado_por) VALUES (?, 'cancelamento', ?, ?, ?, ?)").bind(b.variacao_id, -b.qtd, `Cancelamento ${p.order_nsu}: ${motivo}`, id, usuario),
    );
  }
  await gravarComAuditoria(db, mudancas, auditar(db, usuario, "pedido.cancelou", "pedido", id, { status_logistica: p.status_logistica, status_pagamento: p.status_pagamento }, { motivo, status_pagamento: novoPagamento }));
  const devolvidas = baixas.reduce((s, b) => s - b.qtd, 0);
  return c.json({
    ok: true,
    auditoria_id: 0,
    mensagem: `Pedido cancelado.${devolvidas ? ` ${devolvidas} ${devolvidas === 1 ? "peça voltou" : "peças voltaram"} ao estoque.` : ""}${novoPagamento === "estornado" ? " Devolva o dinheiro à cliente." : ""}`,
  });
});

vendas.patch(
  "/pedidos/:id/entrega",
  corpo(z.object({ motoboy: textoOpcional(60), custo_motoboy_centavos: z.number().int().min(0).max(100_000).nullable().optional() })),
  async (c) => {
    const id = Number(c.req.param("id"));
    const d = c.req.valid("json");
    const db = c.env.DB;
    const atual = await db.prepare("SELECT motoboy, custo_motoboy_centavos FROM entregas WHERE pedido_id = ?").bind(id).first<{ motoboy: string | null; custo_motoboy_centavos: number | null }>();
    if (!atual) return erro(c, 404, "Este pedido não é de entrega.");
    const depois = {
      motoboy: d.motoboy === undefined ? atual.motoboy : d.motoboy,
      custo_motoboy_centavos: d.custo_motoboy_centavos === undefined ? atual.custo_motoboy_centavos : d.custo_motoboy_centavos,
    };
    const auditoriaId = await gravarComAuditoria(
      db,
      [db.prepare("UPDATE entregas SET motoboy = ?, custo_motoboy_centavos = ? WHERE pedido_id = ?").bind(depois.motoboy, depois.custo_motoboy_centavos, id)],
      auditar(db, c.get("usuario").email, "entrega.alterou", "pedido", id, atual, depois),
    );
    return c.json({ ok: true, auditoria_id: auditoriaId, mensagem: "Entrega salva." });
  },
);

// ---------- Entregas do dia ----------

vendas.get("/entregas", async (c) => {
  const db = c.env.DB;
  const { results } = await db
    .prepare(
      `SELECT p.id, p.order_nsu, p.status_logistica, p.status_pagamento, p.regiao, p.bairro, p.endereco, p.numero, p.complemento, p.referencia,
              p.frete_centavos, p.total_centavos, p.data_venda, c.nome AS cliente_nome, c.whatsapp AS cliente_whatsapp,
              e.motoboy, e.custo_motoboy_centavos, e.saiu_em, e.entregue_em, b.km
       FROM pedidos p
       LEFT JOIN clientes c ON c.id = p.cliente_id
       LEFT JOIN entregas e ON e.pedido_id = p.id
       LEFT JOIN bairros b ON b.id = p.bairro_id
       WHERE p.entrega_tipo = 'entrega' AND p.status_logistica <> 'cancelado' AND p.${PEDIDO_VALIDO}
         AND (p.status_logistica <> 'entregue' OR substr(e.entregue_em, 1, 10) >= ?)
       ORDER BY p.status_logistica = 'entregue', b.km IS NULL, b.km, p.id`,
    )
    .bind(new Date(Date.now() - 36 * 3600 * 1000).toISOString().slice(0, 10))
    .all();
  return c.json(results);
});

// ---------- Lançamentos do mês ----------

vendas.get("/lancamentos", async (c) => {
  const mes = c.req.query("mes") && mesValido(c.req.query("mes")!) ? c.req.query("mes")! : mesAtualBelem();
  const db = c.env.DB;
  const [pedidos, despesas] = await db.batch([
    db.prepare(`${SELECT_PEDIDO} WHERE substr(p.data_venda, 1, 7) = ? GROUP BY p.id`).bind(mes),
    db.prepare("SELECT id, data, categoria, descricao, valor_centavos, pago, cancelado_em FROM despesas WHERE substr(data, 1, 7) = ?").bind(mes),
  ]);
  const lista: Lancamento[] = [
    ...(pedidos!.results as PedidoResumo[]).map((p) => ({
      tipo: "venda" as const,
      id: p.id,
      data: p.data_venda,
      descricao: `Venda · ${p.cliente_nome ?? "Cliente sem nome"} · ${p.itens}`,
      valor_centavos: p.total_centavos,
      situacao: p.status_pagamento,
      cancelado: p.status_logistica === "cancelado",
    })),
    ...(despesas!.results as { id: number; data: string; categoria: string; descricao: string; valor_centavos: number; pago: number; cancelado_em: string | null }[]).map((d) => ({
      tipo: "despesa" as const,
      id: d.id,
      data: d.data,
      descricao: `Despesa · ${d.descricao}`,
      valor_centavos: d.valor_centavos,
      situacao: d.pago ? "pago" : "a pagar",
      cancelado: d.cancelado_em !== null,
    })),
  ].sort((a, b) => (a.data === b.data ? b.id - a.id : a.data < b.data ? 1 : -1));
  return c.json(lista);
});

export default vendas;
