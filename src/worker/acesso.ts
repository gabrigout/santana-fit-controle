// Login do painel.
//
// Em produção, o Cloudflare Access fica na frente do Worker e só deixa passar quem entrou
// com um e-mail liberado. Mesmo assim, o Worker confere de novo, por conta própria:
//   1. o JWT do Access (cabeçalho Cf-Access-Jwt-Assertion) tem de ter assinatura válida,
//      vir da equipe certa (ACCESS_EQUIPE) e ser desta aplicação (ACCESS_AUD);
//   2. o e-mail do JWT tem de estar ativo na tabela usuarios do D1.
// Se qualquer coisa faltar, o acesso é recusado. Nunca "abre por padrão".
//
// Só na máquina de quem desenvolve (wrangler dev em localhost, com AMBIENTE=desenvolvimento
// no .dev.vars) o login é simulado com DEV_USUARIO_EMAIL.

import { createRemoteJWKSet, jwtVerify, type JWTVerifyGetKey } from "jose";
import type { Usuario } from "../compartilhado/tipos";

export type MotivoRecusa =
  | "nao_configurado" // ACCESS_EQUIPE ou ACCESS_AUD vazios
  | "sem_token" // pedido chegou sem o JWT do Access
  | "token_invalido" // assinatura, equipe, aplicação ou validade não conferem
  | "sem_email" // token de serviço, sem e-mail de pessoa
  | "nao_liberado"; // e-mail não está ativo na tabela usuarios

export class AcessoRecusado extends Error {
  constructor(readonly motivo: MotivoRecusa) {
    super(motivo);
  }
}

/** Aceita "equipe", "equipe.cloudflareaccess.com" ou "https://equipe.cloudflareaccess.com/". */
export function normalizarEquipe(equipe: string): string {
  const limpo = equipe.trim().replace(/^https?:\/\//, "").replace(/\/+$/, "").toLowerCase();
  if (!limpo) return "";
  return limpo.includes(".") ? limpo : `${limpo}.cloudflareaccess.com`;
}

// As chaves públicas do Access ficam em memória enquanto o Worker estiver vivo.
const chavesPorEquipe = new Map<string, JWTVerifyGetKey>();

function chavesDaEquipe(dominio: string): JWTVerifyGetKey {
  let chaves = chavesPorEquipe.get(dominio);
  if (!chaves) {
    chaves = createRemoteJWKSet(new URL(`https://${dominio}/cdn-cgi/access/certs`));
    chavesPorEquipe.set(dominio, chaves);
  }
  return chaves;
}

export interface ConfigAccess {
  equipe: string;
  aud: string;
  /** Só para os testes: chaves locais no lugar das do Access. */
  chaves?: JWTVerifyGetKey;
}

/** Confere o JWT do Access e devolve o e-mail de quem entrou. */
export async function emailDoTokenAccess(token: string | null, config: ConfigAccess): Promise<string> {
  const dominio = normalizarEquipe(config.equipe);
  const aud = config.aud.trim();
  if (!dominio || !aud) throw new AcessoRecusado("nao_configurado");
  if (!token) throw new AcessoRecusado("sem_token");

  let email: unknown;
  try {
    const { payload } = await jwtVerify(token, config.chaves ?? chavesDaEquipe(dominio), {
      issuer: `https://${dominio}`,
      audience: aud,
      algorithms: ["RS256"],
    });
    email = payload.email;
  } catch {
    throw new AcessoRecusado("token_invalido");
  }
  if (typeof email !== "string" || !email.includes("@")) throw new AcessoRecusado("sem_email");
  return email.toLowerCase();
}

/** Lê o JWT do cabeçalho do Access ou, se faltar, do cookie que o Access grava. */
export function tokenDoPedido(req: Request): string | null {
  const cabecalho = req.headers.get("Cf-Access-Jwt-Assertion");
  if (cabecalho) return cabecalho;
  const cookie = req.headers.get("Cookie") ?? "";
  const achado = cookie.match(/(?:^|;\s*)CF_Authorization=([^;]+)/);
  return achado?.[1] ?? null;
}

/** Login simulado: só com AMBIENTE=desenvolvimento E endereço local. */
export function loginSimulado(req: Request, env: Pick<Env, "AMBIENTE" | "DEV_USUARIO_EMAIL">): string | null {
  if (env.AMBIENTE !== "desenvolvimento" || !env.DEV_USUARIO_EMAIL) return null;
  const host = new URL(req.url).hostname;
  if (host !== "localhost" && host !== "127.0.0.1") return null;
  return env.DEV_USUARIO_EMAIL.toLowerCase();
}

export async function buscarUsuario(db: D1Database, email: string): Promise<Usuario> {
  const usuario = await db
    .prepare("SELECT email, nome, perfil FROM usuarios WHERE email = ? AND ativo = 1")
    .bind(email)
    .first<Usuario>();
  if (!usuario) throw new AcessoRecusado("nao_liberado");
  return usuario;
}

/** Quem está pedindo? Lança AcessoRecusado se não for alguém liberado. */
export async function identificar(req: Request, env: Env): Promise<Usuario> {
  const email =
    loginSimulado(req, env) ??
    (await emailDoTokenAccess(tokenDoPedido(req), { equipe: env.ACCESS_EQUIPE, aud: env.ACCESS_AUD }));
  return buscarUsuario(env.DB, email);
}
