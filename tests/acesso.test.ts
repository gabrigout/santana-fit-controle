import { beforeAll, describe, expect, it } from "vitest";
import { SignJWT, createLocalJWKSet, exportJWK, generateKeyPair, type JWTVerifyGetKey } from "jose";
import { AcessoRecusado, emailDoTokenAccess, loginSimulado, normalizarEquipe, tokenDoPedido } from "../src/worker/acesso";

const EQUIPE = "lojaexemplo.cloudflareaccess.com";
const AUD = "aud-de-exemplo";

let chavePrivada: CryptoKey;
let outraChave: CryptoKey;
let chaves: JWTVerifyGetKey;

beforeAll(async () => {
  const par = await generateKeyPair("RS256");
  chavePrivada = par.privateKey;
  outraChave = (await generateKeyPair("RS256")).privateKey;
  const jwk = { ...(await exportJWK(par.publicKey)), kid: "chave-1", alg: "RS256" };
  chaves = createLocalJWKSet({ keys: [jwk] });
});

async function token(campos: { email?: string; iss?: string; aud?: string; exp?: string; chave?: CryptoKey }) {
  const jwt = new SignJWT(campos.email ? { email: campos.email } : {})
    .setProtectedHeader({ alg: "RS256", kid: "chave-1" })
    .setIssuer(campos.iss ?? `https://${EQUIPE}`)
    .setAudience(campos.aud ?? AUD)
    .setIssuedAt()
    .setExpirationTime(campos.exp ?? "1h");
  return jwt.sign(campos.chave ?? chavePrivada);
}

async function motivo(p: Promise<unknown>) {
  try {
    await p;
    return "aceitou";
  } catch (e) {
    return e instanceof AcessoRecusado ? e.motivo : String(e);
  }
}

describe("JWT do Cloudflare Access", () => {
  const config = () => ({ equipe: EQUIPE, aud: AUD, chaves });

  it("aceita um token válido e devolve o e-mail em minúsculas", async () => {
    expect(await emailDoTokenAccess(await token({ email: "Dona@Exemplo.com" }), config())).toBe("dona@exemplo.com");
  });

  it("recusa tudo enquanto o login não estiver configurado", async () => {
    const t = await token({ email: "dona@exemplo.com" });
    expect(await motivo(emailDoTokenAccess(t, { equipe: "", aud: AUD, chaves }))).toBe("nao_configurado");
    expect(await motivo(emailDoTokenAccess(t, { equipe: EQUIPE, aud: " ", chaves }))).toBe("nao_configurado");
  });

  it("recusa pedido sem token", async () => {
    expect(await motivo(emailDoTokenAccess(null, config()))).toBe("sem_token");
  });

  it("recusa token de outra equipe, de outra aplicação, vencido ou com assinatura falsa", async () => {
    const casos = [
      token({ email: "dona@exemplo.com", iss: "https://outra.cloudflareaccess.com" }),
      token({ email: "dona@exemplo.com", aud: "outra-aplicacao" }),
      token({ email: "dona@exemplo.com", exp: "-1m" }),
      token({ email: "dona@exemplo.com", chave: outraChave }),
    ];
    for (const t of casos) expect(await motivo(emailDoTokenAccess(await t, config()))).toBe("token_invalido");
    expect(await motivo(emailDoTokenAccess("nao-e-um-jwt", config()))).toBe("token_invalido");
  });

  it("recusa token de serviço, sem e-mail de pessoa", async () => {
    expect(await motivo(emailDoTokenAccess(await token({}), config()))).toBe("sem_email");
  });

  it("aceita a equipe escrita de vários jeitos", () => {
    expect(normalizarEquipe("lojaexemplo")).toBe(EQUIPE);
    expect(normalizarEquipe("https://LojaExemplo.cloudflareaccess.com/")).toBe(EQUIPE);
    expect(normalizarEquipe("  ")).toBe("");
  });

  it("lê o token do cabeçalho ou do cookie do Access", () => {
    expect(tokenDoPedido(new Request("https://x", { headers: { "Cf-Access-Jwt-Assertion": "abc" } }))).toBe("abc");
    expect(tokenDoPedido(new Request("https://x", { headers: { Cookie: "a=1; CF_Authorization=xyz; b=2" } }))).toBe("xyz");
    expect(tokenDoPedido(new Request("https://x"))).toBeNull();
  });
});

describe("login simulado (só no computador de quem desenvolve)", () => {
  const dev = { AMBIENTE: "desenvolvimento", DEV_USUARIO_EMAIL: "Dona@Exemplo.com" };

  it("funciona em localhost com AMBIENTE=desenvolvimento", () => {
    expect(loginSimulado(new Request("http://localhost:8787/"), dev)).toBe("dona@exemplo.com");
    expect(loginSimulado(new Request("http://127.0.0.1:8787/api/eu"), dev)).toBe("dona@exemplo.com");
  });

  it("nunca funciona fora de localhost, mesmo com a variável ligada", () => {
    expect(loginSimulado(new Request("https://santana-fit-controle.exemplo.workers.dev/"), dev)).toBeNull();
  });

  it("não funciona sem AMBIENTE=desenvolvimento", () => {
    expect(loginSimulado(new Request("http://localhost:8787/"), { ...dev, AMBIENTE: "" })).toBeNull();
  });
});
