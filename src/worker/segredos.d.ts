// Segredos do Worker (wrangler secret put): não aparecem no wrangler.jsonc nem no repositório.
interface Env {
  /** Token compartilhado com o Worker do site (santana-fit-site) para as rotas /interno/*. */
  INTEGRACAO_TOKEN?: string;
}
