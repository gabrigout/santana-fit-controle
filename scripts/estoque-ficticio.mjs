// Gera scripts/estoque-ficticio.sql: os 13 produtos FICTÍCIOS da base de exemplo do site,
// com estoque de EXEMPLO. Tudo leva o prefixo "exemplo-" no id e "Estoque de exemplo" no motivo.
// Uso: node scripts/estoque-ficticio.mjs [produtos.js do site]   (padrão: tests/fixtures/produtos-site-ficticios.js)
// Custo fica em branco: quem informa é a dona. Para tirar tudo depois: veja o final do .sql.
import { readFileSync, writeFileSync } from "node:fs";

const origem = process.argv[2] ?? new URL("../tests/fixtures/produtos-site-ficticios.js", import.meta.url).pathname;
const js = readFileSync(origem, "utf8");
const site = JSON.parse(js.slice(js.indexOf("{", js.indexOf("window.SANTANA")), js.lastIndexOf("}") + 1));
const t = (v) => (v == null || v === "" ? "NULL" : `'${String(v).replaceAll("'", "''")}'`);
const q = (v) => `'${String(v ?? "").replaceAll("'", "''")}'`;
const c = (r) => (r == null ? "NULL" : String(Math.round(r * 100)));

// Saldos de exemplo, em ordem dos produtos; alguns baixos ou zerados para mostrar os alertas.
const saldos = [8, 6, 5, 3, 12, [4, 6, 2], 4, 9, [3, 1, 0], 7, [2, 5], 10, 14];

const sql = [
  "-- ESTOQUE FICTÍCIO · gerado por scripts/estoque-ficticio.mjs. Não edite à mão.",
  "-- Todos os produtos têm id 'exemplo-...' e os movimentos dizem 'Estoque de exemplo'.",
  "",
  "INSERT OR IGNORE INTO categorias (nome, ordem) VALUES",
  site.categorias.map((n, i) => `  (${t(n)}, ${i + 1})`).join(",\n") + ";",
  "",
  "INSERT OR IGNORE INTO produtos (id, nome, categoria, preco_centavos, atacado_centavos, tecido, descricao, destaque, ordem) VALUES",
  site.produtos.map((p, i) => `  (${t(p.id)}, ${t(p.nome)}, ${t(p.categoria)}, ${c(p.preco)}, ${c(p.atacado)}, ${t(p.tecido)}, ${t(p.descricao)}, ${p.destaque ? 1 : 0}, ${i + 1})`).join(",\n") + ";",
  "",
];
const vars = [], movs = [], fotos = [];
site.produtos.forEach((p, i) => {
  const tams = p.tamanhos.length ? p.tamanhos : [""];
  tams.forEach((tam, j) => {
    const s = Array.isArray(saldos[i]) ? saldos[i][j] : saldos[i];
    vars.push(`  (${t(p.id)}, ${q(tam)}, '', ${s}, ${j + 1})`);
    if (s > 0) movs.push(`  ((SELECT id FROM variacoes WHERE produto_id = ${t(p.id)} AND tamanho = ${q(tam)} AND cor = ''), 'entrada', ${s}, 'Estoque de exemplo', 'Exemplo', 'exemplo')`);
  });
  p.fotos.forEach((f, k) => fotos.push(`  (${t(p.id)}, ${t(f)}, ${k + 1})`));
});
sql.push(
  "INSERT OR IGNORE INTO variacoes (produto_id, tamanho, cor, estoque, ordem) VALUES", vars.join(",\n") + ";", "",
  "INSERT INTO movimentos_estoque (variacao_id, tipo, qtd, motivo, fornecedor, criado_por) VALUES", movs.join(",\n") + ";", "",
  "INSERT OR IGNORE INTO fotos (produto_id, caminho, ordem) VALUES", fotos.join(",\n") + ";", "",
  "-- Para tirar o exemplo depois (nada foi vendido): apague movimentos, fotos, variações e produtos com id 'exemplo-%'.", "",
);
writeFileSync(new URL("./estoque-ficticio.sql", import.meta.url).pathname, sql.join("\n"));
console.log(`${site.produtos.length} produtos, ${vars.length} variações, ${movs.length} entradas`);
