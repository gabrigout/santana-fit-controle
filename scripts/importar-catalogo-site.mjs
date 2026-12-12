// Gera migrations/0005_importa_catalogo_do_site.sql a partir do produtos.js do site.
// Uso: node scripts/importar-catalogo-site.mjs [caminho/do/produtos.js]
// Padrão: tests/fixtures/produtos-site.js (cópia de assets/js/produtos.js do santana-fit-site).
//
// Estoque entra como NULL ("não contado") e custo em branco: a dona preenche no painel.
import { readFileSync, writeFileSync } from "node:fs";

const origem = process.argv[2] ?? new URL("../tests/fixtures/produtos-site.js", import.meta.url).pathname;
const destino = new URL("../migrations/0005_importa_catalogo_do_site.sql", import.meta.url).pathname;

const js = readFileSync(origem, "utf8");
const site = JSON.parse(js.slice(js.indexOf("{", js.indexOf("window.SANTANA")), js.lastIndexOf("}") + 1));

const t = (v) => (v == null || v === "" ? "NULL" : `'${String(v).replaceAll("'", "''")}'`);
const centavos = (reais) => (reais == null ? "NULL" : String(Math.round(reais * 100)));

const linhas = [
  "-- Santana Fit · importação do catálogo do site",
  `-- Gerado por scripts/importar-catalogo-site.mjs a partir do produtos.js do site (${site.produtos.length} produtos). Não edite à mão.`,
  "-- Estoque NULL = ainda não contado. Custo NULL = ainda não informado.",
  "",
  "INSERT INTO categorias (nome, ordem) VALUES",
  site.categorias.map((c, i) => `  (${t(c)}, ${i + 1})`).join(",\n") + ";",
  "",
  "INSERT INTO produtos (id, nome, categoria, preco_centavos, atacado_centavos, tecido, descricao, destaque, nota, ordem) VALUES",
  site.produtos
    .map(
      (p, i) =>
        `  (${t(p.id)}, ${t(p.nome)}, ${t(p.categoria)}, ${centavos(p.preco)}, ${centavos(p.atacado)}, ${t(p.tecido)}, ` +
        `${t(p.descricao)}, ${p.destaque ? 1 : 0}, ${t(p.nota)}, ${i + 1})`,
    )
    .join(",\n") + ";",
  "",
  "-- Uma variação por tamanho. Sem lista de tamanhos (perfumaria) = uma variação com tamanho ''.",
  "INSERT INTO variacoes (produto_id, tamanho, cor, estoque, ordem) VALUES",
  site.produtos
    .flatMap((p) => (p.tamanhos.length ? p.tamanhos : [""]).map((tam, i) => `  (${t(p.id)}, '${tam.replaceAll("'", "''")}', '', NULL, ${i + 1})`))
    .join(",\n") + ";",
  "",
  "INSERT INTO fotos (produto_id, caminho, ordem) VALUES",
  site.produtos.flatMap((p) => p.fotos.map((f, i) => `  (${t(p.id)}, ${t(f)}, ${i + 1})`)).join(",\n") + ";",
  "",
  "-- Depoimentos do modo demonstração (fictícios): só vão ao site enquanto a demonstração estiver ligada.",
  "INSERT INTO depoimentos (nome, texto, exemplo, ordem) VALUES",
  site.depoimentos.map((d, i) => `  (${t(d.nome)}, ${t(d.texto)}, 1, ${i + 1})`).join(",\n") + ";",
  "",
  "-- Configuração do site, igual à de hoje. O endereço e o e-mail ainda são os de exemplo do",
  "-- modo demonstração; a dona troca pelos reais antes de desligar a demonstração.",
  `INSERT INTO configuracoes (chave, valor) VALUES ('site', ${t(
    JSON.stringify({
      demonstracao: site.demonstracao,
      cartaoOnlineAcrescimo: site.cartaoOnlineAcrescimo,
      loja: site.loja,
      aviso: null,
      pausada: false,
      mensagemPausa: "",
    }),
  )});`,
  "",
];

writeFileSync(destino, linhas.join("\n"));
console.log(`${site.produtos.length} produtos e ${site.categorias.length} categorias em migrations/0005_importa_catalogo_do_site.sql`);
