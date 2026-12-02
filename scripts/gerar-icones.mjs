// Gera os ícones do app (fundo preto, "S" dourado em Cormorant Garamond) em public/icones/.
// Uso: npm run icones  (precisa do Playwright com o Chromium instalado na máquina)
import { readFileSync, mkdirSync } from "node:fs";
import { createRequire } from "node:module";

const { chromium } = createRequire(import.meta.url)("playwright");

const fonte = readFileSync(
  new URL("../node_modules/@fontsource/cormorant-garamond/files/cormorant-garamond-latin-600-normal.woff2", import.meta.url),
).toString("base64");

const ICONES = [
  // nome, tamanho, proporção do "S", cantos arredondados?
  ["icone-192", 192, 0.78, false],
  ["icone-512", 512, 0.78, false],
  ["icone-maskable-512", 512, 0.56, false], // área segura do Android: o "S" fica no centro
  ["apple-touch-icon", 180, 0.78, false],
  ["favicon-32", 32, 0.95, true],
];

const destino = new URL("../public/icones/", import.meta.url);
mkdirSync(destino, { recursive: true });

const navegador = await chromium.launch();
const pagina = await navegador.newPage();
for (const [nome, lado, prop, redondo] of ICONES) {
  await pagina.setViewportSize({ width: lado, height: lado });
  await pagina.setContent(`<!doctype html><html><head><style>
    @font-face { font-family: C; src: url(data:font/woff2;base64,${fonte}) format("woff2"); font-weight: 600; }
    html, body { margin: 0; width: ${lado}px; height: ${lado}px; background: transparent; }
    div { width: 100%; height: 100%; display: grid; place-items: center; background: #0e0c09;
          border-radius: ${redondo ? "22%" : "0"}; }
    span { font: 600 ${Math.round(lado * prop)}px/1 C; color: #c8a35a; transform: translateY(-4%); }
  </style></head><body><div><span>S</span></div></body></html>`);
  await pagina.evaluate(() => document.fonts.ready);
  await pagina.screenshot({ path: new URL(`${nome}.png`, destino).pathname, omitBackground: true });
  console.log(`public/icones/${nome}.png`);
}
await navegador.close();
