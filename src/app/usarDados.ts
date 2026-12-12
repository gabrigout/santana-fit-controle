// Carregar dados da API com estado de carregando/erro e um "recarregar".
import { useCallback, useEffect, useState } from "preact/hooks";
import { buscar, mensagemDeErro } from "./api";

export function useDados<T>(caminho: string | null) {
  const [dados, setDados] = useState<T | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [versao, setVersao] = useState(0);

  useEffect(() => {
    if (!caminho) return;
    let ativo = true;
    setErro(null);
    buscar<T>(caminho)
      .then((d) => ativo && setDados(d))
      .catch((e) => ativo && setErro(mensagemDeErro(e)));
    return () => {
      ativo = false;
    };
  }, [caminho, versao]);

  const recarregar = useCallback(() => setVersao((v) => v + 1), []);
  return { dados, erro, recarregar };
}
