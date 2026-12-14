// Auditoria: toda mudança registra quem fez, quando, o antes e o depois.
// Também guarda o que é preciso para desfazer.

export type AcaoAuditada =
  | "produto.criou"
  | "produto.alterou"
  | "categoria.criou"
  | "categoria.alterou"
  | "categoria.ordenou"
  | "variacao.criou"
  | "variacao.alterou"
  | "estoque.moveu"
  | "configuracao.alterou"
  | "depoimento.criou"
  | "depoimento.alterou"
  | "pedido.criou"
  | "pedido.alterou"
  | "pedido.cancelou"
  | "troca.criou"
  | "cliente.criou"
  | "cliente.alterou"
  | "entrega.alterou"
  | "despesa.criou"
  | "despesa.alterou"
  | "despesa.cancelou"
  | "taxas.alterou"
  | "frete.regra"
  | "bairro.alterou"
  | "equipe.criou"
  | "equipe.alterou"
  | "promocao.criou"
  | "promocao.alterou"
  | "site.pedido_criado"
  | "site.pedido_pago"
  | "site.pedido_estornado"
  | "site.pedido_cancelado"
  | "desfez";

/** Use como entidadeId quando o registro acabou de ser criado no mesmo batch. */
export const ID_RECEM_CRIADO = Symbol("id recém-criado");

export interface LinhaAuditoria {
  id: number;
  usuario_email: string;
  acao: AcaoAuditada;
  entidade: string;
  entidade_id: string;
  antes: string | null;
  depois: string | null;
  em: string;
  desfeito_em: string | null;
}

/** Consulta que grava a auditoria; vai no mesmo batch da mudança (tudo ou nada). */
export function auditar(
  db: D1Database,
  usuario: string,
  acao: AcaoAuditada,
  entidade: string,
  entidadeId: string | number | typeof ID_RECEM_CRIADO,
  antes: unknown,
  depois: unknown,
): D1PreparedStatement {
  const json = (v: unknown) => (v === undefined ? null : JSON.stringify(v));
  if (entidadeId === ID_RECEM_CRIADO) {
    return db
      .prepare(
        "INSERT INTO auditoria (usuario_email, acao, entidade, entidade_id, antes, depois) VALUES (?, ?, ?, CAST(last_insert_rowid() AS TEXT), ?, ?)",
      )
      .bind(usuario, acao, entidade, json(antes), json(depois));
  }
  return db
    .prepare("INSERT INTO auditoria (usuario_email, acao, entidade, entidade_id, antes, depois) VALUES (?, ?, ?, ?, ?, ?)")
    .bind(usuario, acao, entidade, String(entidadeId), json(antes), json(depois));
}

/** Roda as mudanças e a auditoria juntas. Devolve o id da auditoria (para desfazer). */
export async function gravarComAuditoria(db: D1Database, mudancas: D1PreparedStatement[], registro: D1PreparedStatement) {
  const resultados = await db.batch([...mudancas, registro]);
  return Number(resultados.at(-1)!.meta.last_row_id);
}

/** Como gravarComAuditoria, para quando a 1ª mudança cria um registro: devolve também o id criado. */
export async function criarComAuditoria(db: D1Database, criar: D1PreparedStatement, registro: D1PreparedStatement) {
  const resultados = await db.batch([criar, registro]);
  return { id: Number(resultados[0]!.meta.last_row_id), auditoriaId: Number(resultados.at(-1)!.meta.last_row_id) };
}
