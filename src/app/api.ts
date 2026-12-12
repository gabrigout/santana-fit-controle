// Conversa com o Worker. Toda falha vira uma mensagem que diz o que fazer.
import type { ErroApi } from "../compartilhado/tipos";

export class FalhaApi extends Error {}

async function pedir<T>(caminho: string, init?: RequestInit): Promise<T> {
  let resposta: Response;
  try {
    resposta = await fetch(caminho, { ...init, headers: { Accept: "application/json", ...init?.headers }, credentials: "same-origin" });
  } catch {
    throw new FalhaApi(
      navigator.onLine
        ? "Não foi possível falar com o painel. Confira a internet e tente de novo."
        : "Sem internet agora. Nada foi salvo. Quando a conexão voltar, tente de novo.",
    );
  }
  // O Access pode devolver a página de login no lugar do JSON quando a sessão expira.
  const tipo = resposta.headers.get("content-type") ?? "";
  if (!tipo.includes("application/json")) {
    throw new FalhaApi("Sua sessão expirou. Recarregue a página para entrar de novo.");
  }
  const corpo = (await resposta.json()) as T | ErroApi;
  if (!resposta.ok) {
    throw new FalhaApi((corpo as ErroApi).erro ?? "Algo deu errado. Tente de novo.");
  }
  return corpo as T;
}

export function buscar<T>(caminho: string): Promise<T> {
  return pedir<T>(caminho);
}

export function enviar<T>(metodo: "POST" | "PATCH" | "PUT", caminho: string, corpo?: unknown): Promise<T> {
  return pedir<T>(caminho, {
    method: metodo,
    headers: corpo === undefined ? {} : { "content-type": "application/json" },
    body: corpo === undefined ? undefined : JSON.stringify(corpo),
  });
}

export const mensagemDeErro = (e: unknown) => (e instanceof FalhaApi ? e.message : "Algo deu errado. Tente de novo.");
