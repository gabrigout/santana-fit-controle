// Navegação por "#/caminho": funciona sem configurar nada no servidor e no app instalado.
import { useEffect, useState } from "preact/hooks";

export function caminhoAtual(): string {
  const h = location.hash.replace(/^#/, "");
  return h.startsWith("/") ? h : "/";
}

export function useCaminho(): string {
  const [caminho, setCaminho] = useState(caminhoAtual);
  useEffect(() => {
    const mudar = () => {
      setCaminho(caminhoAtual());
      window.scrollTo(0, 0);
    };
    addEventListener("hashchange", mudar);
    return () => removeEventListener("hashchange", mudar);
  }, []);
  return caminho;
}

export const link = (caminho: string) => `#${caminho}`;
