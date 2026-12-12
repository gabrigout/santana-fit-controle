// Um tamanho do produto: − [número] +. Tocar no número abre a contagem.
import { useEffect, useState } from "preact/hooks";
import { Minus, Plus } from "lucide-preact";
import { enviar } from "../api";
import { avisarErro, avisarSalvo } from "../avisos";
import { nomeVariacao, situacaoVariacao, type Mudanca } from "../../compartilhado/produtos";

interface Props {
  variacao: { id: number; tamanho: string; cor: string; estoque: number | null; estoque_minimo: number };
  produto: string;
  /** Recarregar a tela depois de mudar (e depois de desfazer). */
  aoMudar: () => void;
}

const TEXTO_SITUACAO = {
  sem_contagem: "não contado",
  esgotado: "esgotado",
  acabando: "acabando",
  ok: "",
} as const;

export function ControleEstoque({ variacao: v, produto, aoMudar }: Props) {
  const [estoque, setEstoque] = useState(v.estoque);
  const [ocupado, setOcupado] = useState(false);
  const [contando, setContando] = useState(false);
  const [valor, setValor] = useState("");
  useEffect(() => setEstoque(v.estoque), [v.estoque]);
  const nome = nomeVariacao(v);
  const situacao = situacaoVariacao({ estoque, estoque_minimo: v.estoque_minimo });

  async function mover(corpo: Record<string, unknown>, otimista: number) {
    const anterior = estoque;
    setEstoque(otimista);
    setOcupado(true);
    try {
      const r = await enviar<Mudanca & { estoque: number }>("POST", `/api/variacoes/${v.id}/movimentos`, corpo);
      setEstoque(r.estoque);
      avisarSalvo(r, aoMudar);
      aoMudar();
    } catch (e) {
      setEstoque(anterior);
      avisarErro(e);
    } finally {
      setOcupado(false);
    }
  }

  function salvarContagem(e: Event) {
    e.preventDefault();
    const n = Number(valor);
    if (!Number.isInteger(n) || n < 0) return avisarErro(new Error("Digite um número inteiro, zero ou mais."));
    setContando(false);
    void mover({ tipo: "contagem", novo: n }, n);
  }

  return (
    <div class={`controle-estoque ${situacao}`}>
      <div class="variacao-nome">
        <b>{nome}</b>
        {situacao !== "ok" && <span class={`situacao-texto ${situacao}`}>{estoque !== null && estoque < 0 ? "negativo: recontar" : TEXTO_SITUACAO[situacao]}</span>}
      </div>
      {contando ? (
        <form class="contagem" onSubmit={salvarContagem}>
          <label class="so-leitor" for={`contagem-${v.id}`}>Quantas peças de {produto} {nome} tem agora?</label>
          <input
            id={`contagem-${v.id}`}
            type="number"
            inputMode="numeric"
            min={0}
            value={valor}
            onInput={(e) => setValor((e.target as HTMLInputElement).value)}
            autoFocus
          />
          <button type="submit" class="botao pequeno">Salvar</button>
          <button type="button" class="botao contorno pequeno" onClick={() => setContando(false)}>Cancelar</button>
        </form>
      ) : estoque === null ? (
        <button type="button" class="botao contorno pequeno" onClick={() => { setValor(""); setContando(true); }} disabled={ocupado}>
          Contar
        </button>
      ) : (
        <div class="botoes-estoque">
          <button type="button" class="botao-estoque" aria-label={`Tirar 1 de ${produto} ${nome}`} disabled={ocupado}
            onClick={() => mover({ tipo: "ajuste", qtd: -1, motivo: "Ajuste rápido (−)" }, estoque - 1)}>
            <Minus size={20} aria-hidden />
          </button>
          <button type="button" class="numero-estoque numero" aria-label={`${estoque} peças. Tocar para contar de novo`}
            onClick={() => { setValor(String(Math.max(0, estoque))); setContando(true); }}>
            {estoque}
          </button>
          <button type="button" class="botao-estoque" aria-label={`Pôr mais 1 de ${produto} ${nome}`} disabled={ocupado}
            onClick={() => mover({ tipo: "ajuste", qtd: 1, motivo: "Ajuste rápido (+)" }, estoque + 1)}>
            <Plus size={20} aria-hidden />
          </button>
        </div>
      )}
    </div>
  );
}
