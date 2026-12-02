// Entrada do deploy direto: o mesmo painel (index.ts), com os arquivos do app
// embutidos no código em vez de enviados como "assets" da Cloudflare.
// O deploy normal, pelo Git (Workers Builds), continua usando src/worker/index.ts.
import app from "../index";
import { ARQUIVOS } from "./arquivos";

const TIPOS: Record<string, string> = {
  html: "text/html; charset=utf-8",
  js: "text/javascript; charset=utf-8",
  css: "text/css; charset=utf-8",
  webmanifest: "application/manifest+json",
  json: "application/json",
  png: "image/png",
  webp: "image/webp",
  svg: "image/svg+xml",
  ico: "image/x-icon",
  woff2: "font/woff2",
  woff: "font/woff",
};

const decodificados = new Map<string, Uint8Array>();

function bytes(caminho: string): Uint8Array | null {
  const base64 = ARQUIVOS[caminho];
  if (base64 === undefined) return null;
  let b = decodificados.get(caminho);
  if (!b) {
    b = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
    decodificados.set(caminho, b);
  }
  return b;
}

/** Faz o papel do binding ASSETS: arquivo pelo caminho, e index.html para o resto (SPA). */
const assetsEmbutidos = {
  async fetch(entrada: RequestInfo | URL): Promise<Response> {
    const url = new URL(entrada instanceof Request ? entrada.url : String(entrada));
    let caminho = url.pathname === "/" ? "/index.html" : url.pathname;
    let conteudo = bytes(caminho);
    if (!conteudo) {
      caminho = "/index.html";
      conteudo = bytes(caminho);
    }
    if (!conteudo) return new Response("Não encontrado.", { status: 404 });
    const extensao = caminho.slice(caminho.lastIndexOf(".") + 1);
    return new Response(conteudo, {
      headers: {
        "content-type": TIPOS[extensao] ?? "application/octet-stream",
        // Arquivos com hash no nome (assets/) nunca mudam; o resto é conferido a cada visita.
        "cache-control": caminho.startsWith("/assets/") ? "public, max-age=31536000, immutable" : "no-cache",
      },
    });
  },
} as unknown as Fetcher;

export default {
  fetch(request: Request, env: Env, ctx: ExecutionContext) {
    return app.fetch(request, { ...env, ASSETS: assetsEmbutidos }, ctx);
  },
} satisfies ExportedHandler<Env>;
