import { ArrowLeft } from "lucide-preact";
import type { Rota } from "../rotas";
import { link } from "../navegacao";

const NOME_FASE: Record<string, string> = {
  F1: "F1 · Produtos e estoque",
  F2: "F2 · Vendas, pedidos e clientes",
  F3: "F3 · Despesas, financeiro e mapa",
  F6: "F6 · Relatórios e extras",
};

export function EmBreve({ rota }: { rota: Rota }) {
  return (
    <div class="em-breve">
      <header class="cabecalho">
        <div>
          <span class="rotulo marca-pequena">Santana Fit</span>
          <h1>{rota.titulo}</h1>
        </div>
      </header>
      <span class="selo-fase">Chega na fase {rota.fase ? NOME_FASE[rota.fase] ?? rota.fase : ""}</span>
      <div class="cartao">
        <p>Esta tela ainda está sendo construída. Quando chegar, ela vai:</p>
        <ul>
          {rota.promessa?.map((p) => (
            <li key={p}>{p}</li>
          ))}
        </ul>
        <a class="botao preto" href={link("/")}>
          <ArrowLeft size={18} aria-hidden /> Voltar ao Início
        </a>
      </div>
    </div>
  );
}
