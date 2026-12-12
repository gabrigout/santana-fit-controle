// Banco D1 de mentira para os testes: o SQLite que vem com o Node (node:sqlite)
// com a mesma interface que o código do Worker usa (prepare/bind/first/all/run/batch).
// Roda todas as migrations de migrations/, na ordem.
import { DatabaseSync } from "node:sqlite";
import { readdirSync, readFileSync } from "node:fs";

const pasta = new URL("../../migrations/", import.meta.url);
const simples = (linha) => (linha ? { ...linha } : linha);

class Consulta {
  constructor(banco, sql, params = []) {
    this.banco = banco;
    this.sql = sql;
    this.params = params;
  }
  bind(...params) {
    return new Consulta(this.banco, this.sql, params);
  }
  async first(coluna) {
    const linha = simples(this.banco.prepare(this.sql).get(...this.params) ?? null);
    return coluna && linha ? linha[coluna] : linha;
  }
  async all() {
    return { success: true, results: this.banco.prepare(this.sql).all(...this.params).map(simples), meta: {} };
  }
  async run() {
    const r = this.banco.prepare(this.sql).run(...this.params);
    return { success: true, results: [], meta: { changes: Number(r.changes), last_row_id: Number(r.lastInsertRowid) } };
  }
  executar() {
    const st = this.banco.prepare(this.sql);
    if (st.columns().length) return { success: true, results: st.all(...this.params).map(simples), meta: {} };
    const r = st.run(...this.params);
    return { success: true, results: [], meta: { changes: Number(r.changes), last_row_id: Number(r.lastInsertRowid) } };
  }
}

export function criarBancoLocal() {
  const banco = new DatabaseSync(":memory:");
  banco.exec("PRAGMA foreign_keys = ON");
  for (const nome of readdirSync(pasta).filter((n) => n.endsWith(".sql")).sort()) {
    banco.exec(readFileSync(new URL(nome, pasta), "utf8"));
  }
  return {
    prepare: (sql) => new Consulta(banco, sql),
    // Como no D1: tudo ou nada.
    async batch(consultas) {
      banco.exec("BEGIN");
      try {
        const resultados = consultas.map((c) => c.executar());
        banco.exec("COMMIT");
        return resultados;
      } catch (e) {
        banco.exec("ROLLBACK");
        throw e;
      }
    },
    async exec(sql) {
      banco.exec(sql);
      return { count: 1, duration: 0 };
    },
  };
}

/** Lê tests/fixtures/produtos-site.js (cópia do catálogo do site) e devolve o objeto window.SANTANA. */
export function catalogoDoSite() {
  const js = readFileSync(new URL("../fixtures/produtos-site.js", import.meta.url), "utf8");
  return JSON.parse(js.slice(js.indexOf("{", js.indexOf("window.SANTANA")), js.lastIndexOf("}") + 1));
}

/** tests/fixtures/frete-site.json (cópia de assets/data/frete.json do site). */
export function freteDoSite() {
  return JSON.parse(readFileSync(new URL("../fixtures/frete-site.json", import.meta.url), "utf8"));
}
