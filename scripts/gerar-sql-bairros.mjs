// Gera migrations/0003_bairros.sql a partir de data/bairros-grande-belem.json.
// Uso: npm run bairros:sql
import { readFileSync, writeFileSync } from "node:fs";

const origem = new URL("../data/bairros-grande-belem.json", import.meta.url);
const destino = new URL("../migrations/0003_bairros.sql", import.meta.url);
const dados = JSON.parse(readFileSync(origem, "utf8"));

const texto = (v) => `'${String(v).replaceAll("'", "''")}'`;
const numero = (v) => (v == null ? "NULL" : String(v));
const centavos = (reais) => (reais == null ? "NULL" : String(Math.round(reais * 100)));

const linhas = dados.bairros.map(
  (b) =>
    `  (${texto(b.bairro)}, ${texto(b.regiao)}, ${texto(b.cidade)}, ${numero(b.lat)}, ${numero(b.lon)}, ` +
    `${numero(b.km_carro)}, ${numero(b.min_carro)}, ${centavos(b.frete)})`,
);

const sql = `-- Santana Fit · bairros atendidos (${dados.bairros.length})
-- Gerado por scripts/gerar-sql-bairros.mjs a partir de data/bairros-grande-belem.json. Não edite à mão.
-- Fonte: ${dados.fonte}
-- frete_centavos NULL = a combinar.

INSERT INTO bairros (nome, regiao, cidade, lat, lon, km, minutos, frete_centavos) VALUES
${linhas.join(",\n")};
`;

writeFileSync(destino, sql);
console.log(`${dados.bairros.length} bairros escritos em migrations/0003_bairros.sql`);
