import type { ComponentChildren } from "preact";
import { Minus, TrendingDown, TrendingUp } from "lucide-preact";
import { variacaoPercentual } from "../../compartilhado/dinheiro";

export type Situacao = "bom" | "atencao" | "problema" | null;

export interface Comparacao {
  atual: number;
  anterior: number;
  nomeAnterior: string; // "novembro"
  /** true quando subir é bom (vendas); false quando subir é ruim (despesas). */
  subirEhBom: boolean;
}

function TextoComparacao({ atual, anterior, nomeAnterior, subirEhBom }: Comparacao) {
  const pct = variacaoPercentual(atual, anterior);
  if (pct === null) {
    return <span class="comparacao neutro">{atual === 0 ? `sem movimento ainda` : `nada em ${nomeAnterior} para comparar`}</span>;
  }
  if (pct === 0) {
    return (
      <span class="comparacao neutro">
        <Minus size={14} aria-hidden /> igual a {nomeAnterior}
      </span>
    );
  }
  const subiu = pct > 0;
  const bom = subiu === subirEhBom;
  const completo = `${Math.abs(pct)}% ${subiu ? "a mais" : "a menos"} que em ${nomeAnterior}`;
  return (
    <span class={`comparacao ${bom ? "bom" : "problema"}`} title={completo}>
      {subiu ? <TrendingUp size={14} aria-hidden /> : <TrendingDown size={14} aria-hidden />}
      <span aria-hidden="true">
        {subiu ? "+" : "−"}
        {Math.abs(pct)}% vs. {nomeAnterior}
      </span>
      <span class="so-leitor">{completo}</span>
    </span>
  );
}

export function CartaoNumero({
  id,
  titulo,
  valor,
  apoio,
  situacao = null,
  comparacao,
  extra,
}: {
  id: string;
  titulo: string;
  valor: string;
  apoio: string;
  situacao?: Situacao;
  comparacao?: Comparacao;
  extra?: ComponentChildren;
}) {
  return (
    <article id={id} class={`cartao numero-cartao${situacao ? ` ${situacao}` : ""}`} aria-labelledby={`${id}-titulo`}>
      <span id={`${id}-titulo`} class="rotulo">{titulo}</span>
      <span class="valor">{valor}</span>
      <span class="apoio">{apoio}</span>
      {extra}
      {comparacao && <TextoComparacao {...comparacao} />}
    </article>
  );
}

export function CartaoCarregando() {
  return (
    <div class="cartao numero-cartao" aria-hidden="true">
      <span class="esqueleto" style={{ width: "60%", height: 12 }} />
      <span class="esqueleto" style={{ width: "80%", height: 30, margin: "10px 0 8px" }} />
      <span class="esqueleto" style={{ width: "70%", height: 12 }} />
    </div>
  );
}
