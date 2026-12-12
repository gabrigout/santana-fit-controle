import type { Usuario } from "../compartilhado/tipos";

/** Contexto do Hono em todo o Worker: bindings do wrangler e o usuário logado. */
export type Contexto = { Bindings: Env; Variables: { usuario: Usuario } };
