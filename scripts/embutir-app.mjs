// Gera src/worker/embutido/arquivos.ts com os arquivos de dist/ dentro do código do Worker.
// Usado só pelo deploy direto (npm run deploy:direto), que não envia "assets" separados.
// Uso: npm run build && node scripts/embutir-app.mjs
import { readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { join, relative } from "node:path";

const raiz = new URL("../dist/", import.meta.url).pathname;
const destino = new URL("../src/worker/embutido/arquivos.ts", import.meta.url).pathname;

function listar(pasta) {
  return readdirSync(pasta).flatMap((nome) => {
    const caminho = join(pasta, nome);
    return statSync(caminho).isDirectory() ? listar(caminho) : [caminho];
  });
}

const arquivos = listar(raiz).sort();
let total = 0;
const linhas = arquivos.map((caminho) => {
  const conteudo = readFileSync(caminho);
  total += conteudo.length;
  return `  ${JSON.stringify("/" + relative(raiz, caminho))}: ${JSON.stringify(conteudo.toString("base64"))},`;
});

writeFileSync(
  destino,
  `// Gerado por scripts/embutir-app.mjs a partir de dist/. Não edite e não envie ao Git.\n` +
    `export const ARQUIVOS: Record<string, string> = {\n${linhas.join("\n")}\n};\n`,
);
console.log(`${arquivos.length} arquivos (${Math.round(total / 1024)} KB) embutidos em src/worker/embutido/arquivos.ts`);
