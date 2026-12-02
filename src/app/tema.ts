// Tema claro ou escuro. Segue o celular, a não ser que a dona escolha um.
export type Tema = "claro" | "escuro";

const CHAVE = "sf-tema";

export function temaSalvo(): Tema | null {
  try {
    const v = localStorage.getItem(CHAVE);
    return v === "claro" || v === "escuro" ? v : null;
  } catch {
    return null;
  }
}

export function temaEmUso(): Tema {
  const salvo = temaSalvo();
  if (salvo) return salvo;
  return matchMedia("(prefers-color-scheme: dark)").matches ? "escuro" : "claro";
}

export function aplicarTema(tema: Tema | null) {
  const raiz = document.documentElement;
  if (tema) raiz.dataset.tema = tema;
  else delete raiz.dataset.tema;
}

export function trocarTema(): Tema {
  const novo: Tema = temaEmUso() === "escuro" ? "claro" : "escuro";
  try {
    localStorage.setItem(CHAVE, novo);
  } catch {
    /* sem armazenamento: vale só até fechar a página */
  }
  aplicarTema(novo);
  return novo;
}
