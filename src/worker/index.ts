// Santana Fit · Worker do painel.
//   /api/*      API do painel (só para quem passou pelo login)
//   /interno/*  integração com o site, só com o INTEGRACAO_TOKEN (catálogo, frete e pedidos)
//   o resto     o app (arquivos de dist/), também só depois do login
import { Hono } from "hono";
import { zValidator } from "@hono/zod-validator";
import { z } from "zod";
import { AcessoRecusado, identificar } from "./acesso";
import { mesesDisponiveis, resumoDoMes } from "./consultas";
import { mensagemRecusa, paginaRecusa } from "./paginas";
import { mesAtualBelem, mesValido } from "../compartilhado/datas";
import loja from "./rotas/loja";
import interno from "./rotas/interno";
import siteRotas from "./rotas/site";
import configuracoesRotas from "./rotas/configuracoes";
import promocoesRotas from "./rotas/promocoes";
import relatoriosRotas from "./rotas/relatorios";
import mapaRotas from "./rotas/mapa";
import trocasRotas from "./rotas/trocas";
import vendasRotas from "./rotas/vendas";
import financeiroRotas from "./rotas/financeiro";
import type { Contexto } from "./tipos";
import type { ErroApi } from "../compartilhado/tipos";

const app = new Hono<Contexto>();

// Cabeçalhos de segurança em tudo que sai daqui.
app.use("*", async (c, next) => {
  await next();
  c.header("X-Content-Type-Options", "nosniff");
  c.header("Referrer-Policy", "same-origin");
  c.header("X-Frame-Options", "DENY");
  c.header("Permissions-Policy", "camera=(), microphone=(), geolocation=()");
});

// Integração com o site (Service Binding + INTEGRACAO_TOKEN), antes do login do Access.
app.route("/interno", interno);

// Login: tudo daqui para baixo exige um usuário liberado.
app.use("*", async (c, next) => {
  try {
    c.set("usuario", await identificar(c.req.raw, c.env));
  } catch (e) {
    if (!(e instanceof AcessoRecusado)) throw e;
    if (c.req.path.startsWith("/api/")) {
      const { status, texto } = mensagemRecusa(e.motivo);
      return c.json<ErroApi>({ erro: texto }, status);
    }
    return paginaRecusa(e.motivo);
  }
  await next();
});

const api = new Hono<Contexto>();

api.use("*", async (c, next) => {
  await next();
  c.header("Cache-Control", "no-store");
});

api.get("/eu", (c) => c.json(c.get("usuario")));

api.get("/meses", async (c) => c.json(await mesesDisponiveis(c.env.DB)));

api.get(
  "/resumo",
  zValidator("query", z.object({ mes: z.string().optional() }), (r, c) => {
    if (!r.success) return c.json<ErroApi>({ erro: "Consulta inválida." }, 400);
  }),
  async (c) => {
    const mes = c.req.valid("query").mes ?? mesAtualBelem();
    if (!mesValido(mes)) return c.json<ErroApi>({ erro: "Mês inválido. Use o formato AAAA-MM, ex.: 2026-12." }, 400);
    return c.json(await resumoDoMes(c.env.DB, mes));
  },
);

api.route("/", loja);
api.route("/", siteRotas);
api.route("/", configuracoesRotas);
api.route("/", promocoesRotas);
api.route("/", relatoriosRotas);
api.route("/", mapaRotas);
api.route("/", trocasRotas);
api.route("/", vendasRotas);
api.route("/", financeiroRotas);

api.notFound((c) => c.json<ErroApi>({ erro: "Endereço não encontrado." }, 404));

app.route("/api", api);

// O app: arquivos gerados pelo Vite. Rotas desconhecidas caem no index.html (SPA).
app.all("*", (c) => c.env.ASSETS.fetch(c.req.raw));

app.onError((e, c) => {
  console.error("Erro no painel:", e);
  return c.json<ErroApi>({ erro: "Algo deu errado do nosso lado. Tente de novo em instantes." }, 500);
});

export default app;
