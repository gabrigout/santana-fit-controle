// API de produtos, categorias e estoque (fase F1).
// Toda mudança passa pela auditoria e pode ser desfeita.
import { Hono } from "hono";
import { zValidator } from "@hono/zod-validator";
import { z, type ZodType } from "zod";
import { auditar, criarComAuditoria, gravarComAuditoria, ID_RECEM_CRIADO, type LinhaAuditoria } from "../auditoria";
import { gravarMudancaSite, lerConfigSite, type MudancaSite } from "../config-site";
import type { Contexto } from "../tipos";
import { desfazerFinanceiro } from "./financeiro";
import { gerarId, nomeVariacao, type Categoria, type Movimento, type ProdutoDetalhe, type ProdutoResumo, type Variacao } from "../../compartilhado/produtos";
import type { ErroApi } from "../../compartilhado/tipos";

const loja = new Hono<Contexto>();

const AGORA = "strftime('%Y-%m-%dT%H:%M:%fZ', 'now')";

/** Valida o corpo com Zod e devolve a primeira mensagem de erro, em português. */
function corpo<T extends ZodType>(esquema: T) {
  return zValidator("json", esquema, (r, c) => {
    if (!r.success) {
      const msg = r.error.issues[0]?.message ?? "Dados inválidos.";
      return c.json<ErroApi>({ erro: msg }, 400);
    }
  });
}

const erro = (c: { json: (b: ErroApi, s: 400 | 404 | 409) => Response }, status: 400 | 404 | 409, msg: string) =>
  c.json({ erro: msg }, status);

// ---------- Esquemas ----------

const dinheiro = z.number().int("Valor inválido.").min(0, "O valor não pode ser negativo.").max(1_000_000, "Valor alto demais.");
const textoOpcional = (max: number) =>
  z.string().trim().max(max, `Use até ${max} letras.`).transform((v) => (v === "" ? null : v)).nullable();

const camposProduto = {
  nome: z.string().trim().min(2, "Escreva o nome do produto.").max(80, "Nome longo demais (até 80 letras)."),
  categoria: z.string().trim().min(1, "Escolha a categoria."),
  preco_centavos: dinheiro,
  atacado_centavos: dinheiro.nullable(),
  custo_centavos: dinheiro.nullable(),
  tecido: textoOpcional(60),
  descricao: z.string().trim().max(600, "Descrição longa demais (até 600 letras)."),
  nota: textoOpcional(120),
  destaque: z.boolean(),
};

const listaCurta = (rotulo: string) =>
  z
    .array(z.string().trim().max(20, `${rotulo} com nome longo demais.`))
    .max(12, `No máximo 12 ${rotulo.toLowerCase()}s.`)
    .transform((l) => [...new Set(l.filter((v) => v !== ""))]);

const esquemaNovoProduto = z.object({ ...camposProduto, tamanhos: listaCurta("Tamanho"), cores: listaCurta("Cor").default([]) });
const esquemaEditarProduto = z.object({ ...camposProduto, ativo: z.boolean() }).partial();

const esquemaMovimento = z.discriminatedUnion("tipo", [
  z.object({
    tipo: z.literal("entrada"),
    qtd: z.number().int().min(1, "A entrada precisa de pelo menos 1 peça.").max(1000, "Quantidade alta demais."),
    fornecedor: textoOpcional(80).optional(),
    custo_unit_centavos: dinheiro.nullable().optional(),
    motivo: textoOpcional(120).optional(),
  }),
  z.object({
    tipo: z.literal("ajuste"),
    qtd: z.number().int().refine((n) => n !== 0, "O ajuste não pode ser zero.").refine((n) => Math.abs(n) <= 1000, "Quantidade alta demais."),
    motivo: z.string().trim().min(2, "Diga o motivo do ajuste.").max(120),
  }),
  z.object({
    tipo: z.literal("contagem"),
    novo: z.number().int().min(0, "A contagem não pode ser negativa.").max(10000, "Quantidade alta demais."),
    motivo: textoOpcional(120).optional(),
  }),
]);

// ---------- Categorias ----------

loja.get("/categorias", async (c) => {
  const { results } = await c.env.DB.prepare(
    `SELECT c.id, c.nome, c.ordem, c.ativa,
            (SELECT COUNT(*) FROM produtos p WHERE p.categoria = c.nome AND p.ativo = 1) AS produtos
     FROM categorias c ORDER BY c.ordem, c.id`,
  ).all<Categoria>();
  return c.json(results);
});

loja.post("/categorias", corpo(z.object({ nome: z.string().trim().min(2, "Escreva o nome da categoria.").max(40) })), async (c) => {
  const { nome } = c.req.valid("json");
  const db = c.env.DB;
  const existe = await db.prepare("SELECT id FROM categorias WHERE nome = ?").bind(nome).first();
  if (existe) return erro(c, 409, "Já existe uma categoria com esse nome.");
  const ordem = ((await db.prepare("SELECT MAX(ordem) AS m FROM categorias").first<number>("m")) ?? 0) + 1;
  const { id, auditoriaId } = await criarComAuditoria(
    db,
    db.prepare("INSERT INTO categorias (nome, ordem) VALUES (?, ?)").bind(nome, ordem),
    auditar(db, c.get("usuario").email, "categoria.criou", "categoria", ID_RECEM_CRIADO, null, { nome }),
  );
  return c.json({ ok: true, auditoria_id: auditoriaId, mensagem: `Categoria "${nome}" criada.`, id }, 201);
});

loja.patch(
  "/categorias/:id",
  corpo(z.object({ nome: z.string().trim().min(2, "Escreva o nome da categoria.").max(40).optional(), ativa: z.boolean().optional() })),
  async (c) => {
    const id = Number(c.req.param("id"));
    const dados = c.req.valid("json");
    const db = c.env.DB;
    const atual = await db.prepare("SELECT id, nome, ativa FROM categorias WHERE id = ?").bind(id).first<{ nome: string; ativa: number }>();
    if (!atual) return erro(c, 404, "Categoria não encontrada.");
    const nome = dados.nome ?? atual.nome;
    const ativa = dados.ativa === undefined ? atual.ativa : dados.ativa ? 1 : 0;
    if (nome !== atual.nome) {
      const outra = await db.prepare("SELECT id FROM categorias WHERE nome = ? AND id <> ?").bind(nome, id).first();
      if (outra) return erro(c, 409, "Já existe uma categoria com esse nome.");
    }
    const mudancas = [db.prepare("UPDATE categorias SET nome = ?, ativa = ? WHERE id = ?").bind(nome, ativa, id)];
    if (nome !== atual.nome) mudancas.push(db.prepare("UPDATE produtos SET categoria = ?, atualizado_em = " + AGORA + " WHERE categoria = ?").bind(nome, atual.nome));
    const auditoriaId = await gravarComAuditoria(
      db,
      mudancas,
      auditar(db, c.get("usuario").email, "categoria.alterou", "categoria", id, { nome: atual.nome, ativa: atual.ativa }, { nome, ativa }),
    );
    return c.json({ ok: true, auditoria_id: auditoriaId, mensagem: "Categoria salva." });
  },
);

loja.put("/categorias/ordem", corpo(z.object({ ids: z.array(z.number().int()).min(1) })), async (c) => {
  const { ids } = c.req.valid("json");
  const db = c.env.DB;
  const { results } = await db.prepare("SELECT id FROM categorias ORDER BY ordem, id").all<{ id: number }>();
  const antes = results.map((r) => r.id);
  if (ids.length !== antes.length || [...ids].sort().join() !== [...antes].sort().join()) {
    return erro(c, 400, "A lista de categorias mudou. Recarregue a tela e tente de novo.");
  }
  const auditoriaId = await gravarComAuditoria(
    db,
    ids.map((id, i) => db.prepare("UPDATE categorias SET ordem = ? WHERE id = ?").bind(i + 1, id)),
    auditar(db, c.get("usuario").email, "categoria.ordenou", "categoria", "ordem", { ids: antes }, { ids }),
  );
  return c.json({ ok: true, auditoria_id: auditoriaId, mensagem: "Ordem salva." });
});

// ---------- Produtos ----------

const CAMPOS_PRODUTO = "id, nome, categoria, preco_centavos, atacado_centavos, custo_centavos, tecido, descricao, nota, destaque, ativo, ordem";
const CAMPOS_EDITAVEIS = ["nome", "categoria", "preco_centavos", "atacado_centavos", "custo_centavos", "tecido", "descricao", "nota", "destaque", "ativo"] as const;

loja.get("/produtos", async (c) => {
  const db = c.env.DB;
  const [produtos, variacoes] = await db.batch([
    db.prepare(
      `SELECT id, nome, categoria, preco_centavos, atacado_centavos, custo_centavos, destaque, ativo, ordem,
              (SELECT caminho FROM fotos f WHERE f.produto_id = p.id ORDER BY f.ordem, f.id LIMIT 1) AS foto
       FROM produtos p ORDER BY p.ordem, p.nome`,
    ),
    db.prepare("SELECT id, produto_id, tamanho, cor, estoque, estoque_minimo FROM variacoes WHERE ativo = 1 ORDER BY produto_id, ordem, id"),
  ]);
  const porProduto = new Map<string, ProdutoResumo["variacoes"]>();
  for (const v of variacoes!.results as (ProdutoResumo["variacoes"][number] & { produto_id: string })[]) {
    const { produto_id, ...resto } = v;
    porProduto.set(produto_id, [...(porProduto.get(produto_id) ?? []), resto]);
  }
  const lista = (produtos!.results as Omit<ProdutoResumo, "variacoes">[]).map((p) => ({ ...p, variacoes: porProduto.get(p.id) ?? [] }));
  return c.json(lista satisfies ProdutoResumo[]);
});

loja.get("/produtos/:id", async (c) => {
  const id = c.req.param("id");
  const db = c.env.DB;
  const [produto, variacoes, fotos, movimentos] = await db.batch([
    db.prepare(`SELECT ${CAMPOS_PRODUTO} FROM produtos WHERE id = ?`).bind(id),
    db.prepare("SELECT * FROM variacoes WHERE produto_id = ? ORDER BY ativo DESC, ordem, id").bind(id),
    db.prepare("SELECT id, caminho, ordem FROM fotos WHERE produto_id = ? ORDER BY ordem, id").bind(id),
    db
      .prepare(
        `SELECT m.id, m.variacao_id, v.tamanho, v.cor, m.tipo, m.qtd, m.motivo, m.fornecedor, m.criado_por, m.criado_em
         FROM movimentos_estoque m JOIN variacoes v ON v.id = m.variacao_id
         WHERE v.produto_id = ? ORDER BY m.id DESC LIMIT 30`,
      )
      .bind(id),
  ]);
  const p = produto!.results[0] as Omit<ProdutoDetalhe, "variacoes" | "fotos" | "movimentos"> | undefined;
  if (!p) return erro(c, 404, "Produto não encontrado.");
  return c.json({
    ...p,
    variacoes: variacoes!.results as Variacao[],
    fotos: fotos!.results as ProdutoDetalhe["fotos"],
    movimentos: movimentos!.results as Movimento[],
  } satisfies ProdutoDetalhe);
});

async function categoriaExiste(db: D1Database, nome: string) {
  return Boolean(await db.prepare("SELECT 1 FROM categorias WHERE nome = ?").bind(nome).first());
}

loja.post("/produtos", corpo(esquemaNovoProduto), async (c) => {
  const d = c.req.valid("json");
  const db = c.env.DB;
  if (!(await categoriaExiste(db, d.categoria))) return erro(c, 400, "Escolha uma categoria da lista.");
  if (d.atacado_centavos !== null && d.atacado_centavos > d.preco_centavos) {
    return erro(c, 400, "O preço de atacado não pode ser maior que o de varejo.");
  }
  const base = gerarId(d.nome) || "produto";
  let id = base;
  for (let n = 2; await db.prepare("SELECT 1 FROM produtos WHERE id = ?").bind(id).first(); n++) id = `${base}-${n}`;
  const ordem = ((await db.prepare("SELECT MAX(ordem) AS m FROM produtos").first<number>("m")) ?? 0) + 1;

  const tamanhos = d.tamanhos.length ? d.tamanhos : [""];
  const cores = d.cores.length ? d.cores : [""];
  const variacoes = tamanhos.flatMap((t) => cores.map((cor) => ({ tamanho: t, cor })));

  const auditoriaId = await gravarComAuditoria(
    db,
    [
      db
        .prepare(
          `INSERT INTO produtos (id, nome, categoria, preco_centavos, atacado_centavos, custo_centavos, tecido, descricao, nota, destaque, ordem)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        )
        .bind(id, d.nome, d.categoria, d.preco_centavos, d.atacado_centavos, d.custo_centavos, d.tecido, d.descricao, d.nota, d.destaque ? 1 : 0, ordem),
      ...variacoes.map((v, i) =>
        db.prepare("INSERT INTO variacoes (produto_id, tamanho, cor, estoque, ordem) VALUES (?, ?, ?, NULL, ?)").bind(id, v.tamanho, v.cor, i + 1),
      ),
    ],
    auditar(db, c.get("usuario").email, "produto.criou", "produto", id, null, { ...d, id }),
  );
  return c.json({ ok: true, auditoria_id: auditoriaId, mensagem: `"${d.nome}" criado.`, id }, 201);
});

loja.patch("/produtos/:id", corpo(esquemaEditarProduto), async (c) => {
  const id = c.req.param("id");
  const d = c.req.valid("json");
  const db = c.env.DB;
  const atual = await db.prepare(`SELECT ${CAMPOS_PRODUTO} FROM produtos WHERE id = ?`).bind(id).first<Record<string, unknown>>();
  if (!atual) return erro(c, 404, "Produto não encontrado.");
  if (d.categoria !== undefined && !(await categoriaExiste(db, d.categoria))) return erro(c, 400, "Escolha uma categoria da lista.");

  const novo: Record<string, unknown> = {};
  for (const campo of CAMPOS_EDITAVEIS) {
    const v = d[campo];
    if (v === undefined) continue;
    novo[campo] = typeof v === "boolean" ? (v ? 1 : 0) : v;
  }
  const preco = (novo.preco_centavos ?? atual.preco_centavos) as number;
  const atacado = (novo.atacado_centavos === undefined ? atual.atacado_centavos : novo.atacado_centavos) as number | null;
  if (atacado !== null && atacado > preco) return erro(c, 400, "O preço de atacado não pode ser maior que o de varejo.");

  const mudou = Object.keys(novo).filter((k) => novo[k] !== atual[k]);
  if (mudou.length === 0) return c.json({ ok: true, auditoria_id: 0, mensagem: "Nada mudou." });
  const antes = Object.fromEntries(mudou.map((k) => [k, atual[k]]));
  const depois = Object.fromEntries(mudou.map((k) => [k, novo[k]]));

  const auditoriaId = await gravarComAuditoria(
    db,
    [
      db
        .prepare(`UPDATE produtos SET ${mudou.map((k) => `${k} = ?`).join(", ")}, atualizado_em = ${AGORA} WHERE id = ?`)
        .bind(...mudou.map((k) => novo[k]), id),
    ],
    auditar(db, c.get("usuario").email, "produto.alterou", "produto", id, antes, depois),
  );
  const mensagem = depois.ativo === 0 ? "Produto desativado: ele sai do site." : depois.ativo === 1 ? "Produto ativado." : "Produto salvo.";
  return c.json({ ok: true, auditoria_id: auditoriaId, mensagem });
});

// ---------- Variações e estoque ----------

loja.post(
  "/produtos/:id/variacoes",
  corpo(z.object({ tamanho: z.string().trim().max(20), cor: z.string().trim().max(20).default("") })),
  async (c) => {
    const produtoId = c.req.param("id");
    const { tamanho, cor } = c.req.valid("json");
    const db = c.env.DB;
    if (!(await db.prepare("SELECT 1 FROM produtos WHERE id = ?").bind(produtoId).first())) return erro(c, 404, "Produto não encontrado.");
    const existe = await db
      .prepare("SELECT id, ativo FROM variacoes WHERE produto_id = ? AND tamanho = ? AND cor = ?")
      .bind(produtoId, tamanho, cor)
      .first<{ id: number; ativo: number }>();
    if (existe?.ativo === 1) return erro(c, 409, `"${nomeVariacao({ tamanho, cor })}" já existe neste produto.`);
    if (existe) {
      const auditoriaId = await gravarComAuditoria(
        db,
        [db.prepare("UPDATE variacoes SET ativo = 1 WHERE id = ?").bind(existe.id)],
        auditar(db, c.get("usuario").email, "variacao.alterou", "variacao", existe.id, { ativo: 0 }, { ativo: 1 }),
      );
      return c.json({ ok: true, auditoria_id: auditoriaId, mensagem: `"${nomeVariacao({ tamanho, cor })}" voltou a ficar ativo.` });
    }
    const ordem = ((await db.prepare("SELECT MAX(ordem) AS m FROM variacoes WHERE produto_id = ?").bind(produtoId).first<number>("m")) ?? 0) + 1;
    const { auditoriaId } = await criarComAuditoria(
      db,
      db.prepare("INSERT INTO variacoes (produto_id, tamanho, cor, estoque, ordem) VALUES (?, ?, ?, NULL, ?)").bind(produtoId, tamanho, cor, ordem),
      auditar(db, c.get("usuario").email, "variacao.criou", "variacao", ID_RECEM_CRIADO, null, { produto_id: produtoId, tamanho, cor }),
    );
    return c.json({ ok: true, auditoria_id: auditoriaId, mensagem: `"${nomeVariacao({ tamanho, cor })}" adicionado.` }, 201);
  },
);

loja.patch(
  "/variacoes/:id",
  corpo(z.object({ estoque_minimo: z.number().int().min(0).max(1000).optional(), ativo: z.boolean().optional() })),
  async (c) => {
    const id = Number(c.req.param("id"));
    const d = c.req.valid("json");
    const db = c.env.DB;
    const atual = await db.prepare("SELECT estoque_minimo, ativo FROM variacoes WHERE id = ?").bind(id).first<{ estoque_minimo: number; ativo: number }>();
    if (!atual) return erro(c, 404, "Tamanho não encontrado.");
    const depois = { estoque_minimo: d.estoque_minimo ?? atual.estoque_minimo, ativo: d.ativo === undefined ? atual.ativo : d.ativo ? 1 : 0 };
    const auditoriaId = await gravarComAuditoria(
      db,
      [db.prepare("UPDATE variacoes SET estoque_minimo = ?, ativo = ? WHERE id = ?").bind(depois.estoque_minimo, depois.ativo, id)],
      auditar(db, c.get("usuario").email, "variacao.alterou", "variacao", id, atual, depois),
    );
    return c.json({ ok: true, auditoria_id: auditoriaId, mensagem: depois.ativo === 0 ? "Tamanho desativado." : "Salvo." });
  },
);

loja.post("/variacoes/:id/movimentos", corpo(esquemaMovimento), async (c) => {
  const id = Number(c.req.param("id"));
  const d = c.req.valid("json");
  const db = c.env.DB;
  const usuario = c.get("usuario").email;
  const v = await db
    .prepare("SELECT v.estoque, v.tamanho, v.cor, p.nome FROM variacoes v JOIN produtos p ON p.id = v.produto_id WHERE v.id = ?")
    .bind(id)
    .first<{ estoque: number | null; tamanho: string; cor: string; nome: string }>();
  if (!v) return erro(c, 404, "Tamanho não encontrado.");

  const antes = v.estoque;
  const depois = d.tipo === "contagem" ? d.novo : (antes ?? 0) + d.qtd;
  const delta = depois - (antes ?? 0);
  if (delta === 0 && antes !== null) return c.json({ ok: true, auditoria_id: 0, mensagem: "O estoque já estava assim.", estoque: depois });

  const tipo = d.tipo === "contagem" ? "ajuste" : d.tipo;
  const motivo =
    d.tipo === "contagem"
      ? [`Contagem: ${antes === null ? "não contado" : antes} → ${depois}`, d.motivo].filter(Boolean).join(" · ")
      : (d.motivo ?? null);
  const mudancas = [db.prepare("UPDATE variacoes SET estoque = ? WHERE id = ?").bind(depois, id)];
  if (delta !== 0) {
    mudancas.push(
      db
        .prepare(
          "INSERT INTO movimentos_estoque (variacao_id, tipo, qtd, motivo, fornecedor, custo_unit_centavos, criado_por) VALUES (?, ?, ?, ?, ?, ?, ?)",
        )
        .bind(id, tipo, delta, motivo, d.tipo === "entrada" ? (d.fornecedor ?? null) : null, d.tipo === "entrada" ? (d.custo_unit_centavos ?? null) : null, usuario),
    );
  }
  const auditoriaId = await gravarComAuditoria(db, mudancas, auditar(db, usuario, "estoque.moveu", "variacao", id, { estoque: antes }, { estoque: depois, tipo, qtd: delta, motivo }));
  const nome = `${v.nome} (${nomeVariacao(v)})`;
  return c.json({ ok: true, auditoria_id: auditoriaId, mensagem: `${nome}: ${depois} ${depois === 1 ? "peça" : "peças"}.`, estoque: depois });
});

// ---------- Desfazer ----------

loja.post("/desfazer/:id", async (c) => {
  const id = Number(c.req.param("id"));
  const db = c.env.DB;
  const usuario = c.get("usuario").email;
  const linha = await db.prepare("SELECT * FROM auditoria WHERE id = ?").bind(id).first<LinhaAuditoria>();
  if (!linha) return erro(c, 404, "Mudança não encontrada.");
  if (linha.desfeito_em) return erro(c, 409, "Essa mudança já foi desfeita.");
  const ultima = await db
    .prepare("SELECT MAX(id) AS m FROM auditoria WHERE entidade = ? AND entidade_id = ? AND desfeito_em IS NULL AND acao <> 'desfez'")
    .bind(linha.entidade, linha.entidade_id)
    .first<number>("m");
  if (ultima !== id) return erro(c, 409, "Já houve outra mudança depois desta. Desfaça a mais recente primeiro.");

  const antes = linha.antes ? (JSON.parse(linha.antes) as Record<string, unknown>) : {};
  const depois = linha.depois ? (JSON.parse(linha.depois) as Record<string, unknown>) : {};
  const alvo = linha.entidade_id;
  const mudancas: D1PreparedStatement[] = [];

  switch (linha.acao) {
    case "produto.criou":
      mudancas.push(db.prepare(`UPDATE produtos SET ativo = 0, atualizado_em = ${AGORA} WHERE id = ?`).bind(alvo));
      break;
    case "produto.alterou": {
      const campos = Object.keys(antes).filter((k) => (CAMPOS_EDITAVEIS as readonly string[]).includes(k));
      if (campos.length) {
        mudancas.push(
          db.prepare(`UPDATE produtos SET ${campos.map((k) => `${k} = ?`).join(", ")}, atualizado_em = ${AGORA} WHERE id = ?`).bind(...campos.map((k) => antes[k]), alvo),
        );
      }
      break;
    }
    case "categoria.criou":
      mudancas.push(db.prepare("UPDATE categorias SET ativa = 0 WHERE id = ?").bind(Number(alvo)));
      break;
    case "categoria.alterou":
      mudancas.push(db.prepare("UPDATE categorias SET nome = ?, ativa = ? WHERE id = ?").bind(antes.nome, antes.ativa, Number(alvo)));
      if (antes.nome !== depois.nome) {
        mudancas.push(db.prepare(`UPDATE produtos SET categoria = ?, atualizado_em = ${AGORA} WHERE categoria = ?`).bind(antes.nome, depois.nome));
      }
      break;
    case "categoria.ordenou":
      (antes.ids as number[]).forEach((cid, i) => mudancas.push(db.prepare("UPDATE categorias SET ordem = ? WHERE id = ?").bind(i + 1, cid)));
      break;
    case "variacao.criou":
      mudancas.push(db.prepare("UPDATE variacoes SET ativo = 0 WHERE id = ?").bind(Number(alvo)));
      break;
    case "variacao.alterou":
      mudancas.push(
        db.prepare("UPDATE variacoes SET estoque_minimo = COALESCE(?, estoque_minimo), ativo = COALESCE(?, ativo) WHERE id = ?").bind(antes.estoque_minimo ?? null, antes.ativo ?? null, Number(alvo)),
      );
      break;
    case "estoque.moveu": {
      const atual = await db.prepare("SELECT estoque FROM variacoes WHERE id = ?").bind(Number(alvo)).first<number | null>("estoque");
      if (atual !== depois.estoque) return erro(c, 409, "O estoque mudou depois disso (uma venda ou outro ajuste). Ajuste à mão.");
      const volta = antes.estoque as number | null;
      const qtd = (volta ?? 0) - (atual ?? 0);
      mudancas.push(db.prepare("UPDATE variacoes SET estoque = ? WHERE id = ?").bind(volta, Number(alvo)));
      if (qtd !== 0) {
        mudancas.push(
          db.prepare("INSERT INTO movimentos_estoque (variacao_id, tipo, qtd, motivo, criado_por) VALUES (?, 'ajuste', ?, ?, ?)").bind(Number(alvo), qtd, "Desfeito pelo painel", usuario),
        );
      }
      break;
    }
    case "configuracao.alterou":
      mudancas.push(...gravarMudancaSite(db, await lerConfigSite(db), antes as MudancaSite));
      break;
    case "depoimento.criou":
      mudancas.push(db.prepare("UPDATE depoimentos SET ativo = 0 WHERE id = ?").bind(Number(alvo)));
      break;
    case "depoimento.alterou":
      mudancas.push(db.prepare("UPDATE depoimentos SET nome = ?, texto = ?, ativo = ? WHERE id = ?").bind(antes.nome, antes.texto, antes.ativo, Number(alvo)));
      break;
    case "frete.regra": {
      const atuais = await db.prepare("SELECT id, frete_centavos FROM bairros").all<{ id: number; frete_centavos: number | null }>();
      const esperado = new Map((depois.precos as { id: number; frete_centavos: number | null }[]).map((p) => [p.id, p.frete_centavos]));
      if (atuais.results.some((b) => esperado.has(b.id) && esperado.get(b.id) !== b.frete_centavos)) {
        return erro(c, 409, "Algum frete de bairro mudou depois disso. Ajuste à mão.");
      }
      const regra = antes.regra as Record<string, unknown>;
      mudancas.push(
        db
          .prepare("UPDATE configuracoes SET valor = ?, atualizado_por = ?, atualizado_em = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE chave = 'regra_frete'")
          .bind(JSON.stringify(regra), usuario),
      );
      for (const p of antes.precos as { id: number; frete_centavos: number | null }[]) {
        if (esperado.get(p.id) !== p.frete_centavos) mudancas.push(db.prepare("UPDATE bairros SET frete_centavos = ? WHERE id = ?").bind(p.frete_centavos, p.id));
      }
      break;
    }
    case "bairro.alterou":
      mudancas.push(db.prepare("UPDATE bairros SET frete_centavos = ?, ativo = ? WHERE id = ?").bind(antes.frete_centavos ?? null, antes.ativo, Number(alvo)));
      break;
    case "promocao.criou":
      mudancas.push(db.prepare("UPDATE promocoes SET ativa = 0 WHERE id = ?").bind(Number(alvo)));
      break;
    case "promocao.alterou":
      mudancas.push(
        db
          .prepare("UPDATE promocoes SET nome = ?, tipo = ?, alvo_tipo = ?, alvo = ?, valor = ?, inicio = ?, fim = ?, ativa = ? WHERE id = ?")
          .bind(antes.nome, antes.tipo, antes.alvo_tipo, antes.alvo ?? null, antes.valor, antes.inicio, antes.fim, antes.ativa, Number(alvo)),
      );
      break;
    case "equipe.criou":
      if (alvo.toLowerCase() === usuario.toLowerCase()) return erro(c, 400, "Você não pode tirar o próprio acesso.");
      mudancas.push(db.prepare("UPDATE usuarios SET ativo = 0 WHERE email = ?").bind(alvo));
      break;
    case "equipe.alterou":
      if (alvo.toLowerCase() === usuario.toLowerCase() && antes.ativo === 0) return erro(c, 400, "Você não pode tirar o próprio acesso.");
      mudancas.push(db.prepare("UPDATE usuarios SET nome = ?, perfil = ?, ativo = ? WHERE email = ?").bind(antes.nome, antes.perfil, antes.ativo, alvo));
      break;
    case "pedido.alterou": {
      const atual = await db.prepare("SELECT status_logistica, status_pagamento FROM pedidos WHERE id = ?").bind(Number(alvo)).first<Record<string, string>>();
      if (!atual || atual.status_logistica === "cancelado") return erro(c, 409, "O pedido mudou depois disso. Ajuste à mão.");
      for (const k of ["status_logistica", "status_pagamento"]) {
        if (k in depois && atual[k] !== depois[k]) return erro(c, 409, "O pedido mudou depois disso. Ajuste à mão.");
      }
      const campos = Object.keys(antes).filter((k) => ["status_logistica", "entregue_em", "status_pagamento", "pago_em"].includes(k));
      mudancas.push(db.prepare(`UPDATE pedidos SET ${campos.map((k) => `${k} = ?`).join(", ")}, atualizado_em = ${AGORA} WHERE id = ?`).bind(...campos.map((k) => antes[k]), Number(alvo)));
      if ("status_pagamento" in antes) {
        mudancas.push(db.prepare("UPDATE pagamentos SET status = ?, pago_em = ? WHERE pedido_id = ?").bind(antes.status_pagamento, antes.pago_em ?? null, Number(alvo)));
      }
      if (antes.status_logistica === "pronto" && depois.status_logistica === "saiu_entrega") {
        mudancas.push(db.prepare("UPDATE entregas SET saiu_em = NULL WHERE pedido_id = ?").bind(Number(alvo)));
      }
      if (depois.status_logistica === "entregue") mudancas.push(db.prepare("UPDATE entregas SET entregue_em = NULL WHERE pedido_id = ?").bind(Number(alvo)));
      break;
    }
    case "cliente.alterou": {
      const campos = Object.keys(antes).filter((k) => ["nome", "whatsapp", "bairro_id", "endereco", "numero", "complemento", "referencia", "aniversario", "observacoes"].includes(k));
      mudancas.push(db.prepare(`UPDATE clientes SET ${campos.map((k) => `${k} = ?`).join(", ")}, atualizado_em = ${AGORA} WHERE id = ?`).bind(...campos.map((k) => antes[k]), Number(alvo)));
      break;
    }
    case "entrega.alterou":
      mudancas.push(db.prepare("UPDATE entregas SET motoboy = ?, custo_motoboy_centavos = ? WHERE pedido_id = ?").bind(antes.motoboy ?? null, antes.custo_motoboy_centavos ?? null, Number(alvo)));
      break;
    default: {
      const financeiras = await desfazerFinanceiro(db, linha, usuario);
      if (financeiras === null) return erro(c, 400, "Esta mudança não pode ser desfeita.");
      if (typeof financeiras === "string") return erro(c, 409, financeiras);
      mudancas.push(...financeiras);
    }
  }

  mudancas.push(db.prepare(`UPDATE auditoria SET desfeito_em = ${AGORA} WHERE id = ?`).bind(id));
  await gravarComAuditoria(db, mudancas, auditar(db, usuario, "desfez", linha.entidade, linha.entidade_id, { auditoria_id: id, acao: linha.acao }, null));
  return c.json({ ok: true, auditoria_id: 0, mensagem: "Desfeito." });
});

export default loja;
