// Rotas que o site da loja chama (por Service Binding), antes do login do Access.
// Só respondem com o INTEGRACAO_TOKEN correto. Contrato: santana-fit-site/docs/painel.md
// e docs/integracao.md (eventos de pedido, F4).
import { Hono } from "hono";
import { carregarCatalogo } from "../catalogo";
import { carregarFrete } from "../frete";
import { esquemaEvento, EventoRecusado, PedidoDesconhecido, processarEvento, registrarFalha } from "../eventos";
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
// Pedidos do site (F4). 200: feito, repetido ou ignorado (o site não precisa mandar de novo).
// 400/409: o evento nunca vai dar certo (o site guarda e avisa). 404: falta o pedido.criado
// (mande-o e tente de novo). 500: tente de novo mais tarde.
interno.post("/eventos", async (c) => {
  let bruto: unknown;
  try {
    bruto = await c.req.json();
  } catch {
    return c.json<ErroApi>({ erro: "Corpo inválido: mande JSON." }, 400);
  }
  const lido = esquemaEvento.safeParse(bruto);
  if (!lido.success) {
    const q = lido.error.issues[0];
    return c.json<ErroApi>({ erro: `Evento inválido: ${q ? `${q.path.join(".") || "corpo"}: ${q.message.replace(/\.$/, "")}` : "formato errado"}.` }, 400);
  }
  const ev = lido.data;
  try {
    return c.json({ ok: true, ...(await processarEvento(c.env.DB, ev)) });
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    await registrarFalha(c.env.DB, ev, msg).catch(() => undefined);
    if (e instanceof EventoRecusado) return c.json<ErroApi>({ erro: msg }, 409);
    if (e instanceof PedidoDesconhecido) return c.json<ErroApi>({ erro: msg }, 404);
    console.log("evento do site falhou", ev.id, ev.tipo, msg);
    return c.json<ErroApi>({ erro: "Não foi possível gravar o evento agora. Mande de novo." }, 500);
  }
});

interno.all("*", (c) => c.json<ErroApi>({ erro: "Endereço não encontrado." }, 404));

export default interno;
