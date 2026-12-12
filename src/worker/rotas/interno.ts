// Rotas que o site da loja chama (por Service Binding), antes do login do Access.
// Só respondem com o INTEGRACAO_TOKEN correto. Contrato: santana-fit-site/docs/painel.md.
import { Hono } from "hono";
import { carregarCatalogo } from "../catalogo";
import { carregarFrete } from "../frete";
import type { ErroApi } from "../../compartilhado/tipos";

const interno = new Hono<{ Bindings: Env }>();

/** Compara os dois textos sem vazar pelo tempo de resposta quanto deles é igual. */
export async function tokensIguais(recebido: string, esperado: string): Promise<boolean> {
  const codificar = (t: string) => crypto.subtle.digest("SHA-256", new TextEncoder().encode(t));
  const [a, b] = (await Promise.all([codificar(recebido), codificar(esperado)])).map((d) => new Uint8Array(d));
  let diferenca = 0;
  for (let i = 0; i < a!.length; i++) diferenca |= a![i]! ^ b![i]!;
  return diferenca === 0;
}

interno.use("*", async (c, next) => {
  c.header("Cache-Control", "no-store");
  const esperado = c.env.INTEGRACAO_TOKEN;
  if (!esperado) return c.json<ErroApi>({ erro: "Integração com o site ainda não configurada." }, 503);
  const cabecalho = c.req.header("Authorization") ?? "";
  const recebido = cabecalho.startsWith("Bearer ") ? cabecalho.slice(7) : "";
  if (!recebido || !(await tokensIguais(recebido, esperado))) {
    return c.json<ErroApi>({ erro: "Não autorizado." }, 401);
  }
  await next();
});

interno.get("/catalogo", async (c) => c.json(await carregarCatalogo(c.env.DB)));
interno.get("/frete", async (c) => c.json(await carregarFrete(c.env.DB)));
interno.all("*", (c) => c.json<ErroApi>({ erro: "Endereço não encontrado." }, 404));

export default interno;
