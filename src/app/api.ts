// Conversa com o Worker. Toda falha vira uma mensagem que diz o que fazer.
import type { ErroApi } from "../compartilhado/tipos";

export class FalhaApi extends Error {}

export async function buscar<T>(caminho: string): Promise<T> {
  let resposta: Response;
  try {
    resposta = await fetch(caminho, { headers: { Accept: "application/json" }, credentials: "same-origin" });
  } catch {
    throw new FalhaApi(
      navigator.onLine
        ? "Não foi possível falar com o painel. Confira a internet e tente de novo."
        : "Sem internet agora. Quando a conexão voltar, toque em Tentar de novo.",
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
