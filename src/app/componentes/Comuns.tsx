// Pedaços de tela repetidos: cabeçalho, erro com "tentar de novo", carregando, foto do produto.
import type { ComponentChildren } from "preact";
import { ChevronDown, CircleAlert, ImageOff, RefreshCw } from "lucide-preact";
import type { MesDisponivel } from "../../compartilhado/tipos";
import { urlFoto } from "../config";

export function Cabecalho({ titulo, children }: { titulo: string; children?: ComponentChildren }) {
  return (
    <header class="cabecalho">
      <div>
        <span class="rotulo marca-pequena">Santana Fit</span>
        <h1>{titulo}</h1>
      </div>
      {children && <div class="acoes">{children}</div>}
    </header>
  );
}

export function ErroComBotao({ erro, aoTentar }: { erro: string; aoTentar: () => void }) {
  return (
    <div class="aviso problema" role="alert">
      <CircleAlert size={20} aria-hidden />
      <span>{erro}</span>
      <button type="button" class="botao contorno" onClick={aoTentar}>
        <RefreshCw size={16} aria-hidden /> Tentar de novo
      </button>
    </div>
  );
}

export function Carregando({ linhas = 4 }: { linhas?: number }) {
  return (
    <div class="lista-cartoes" aria-busy="true" aria-label="Carregando">
      {Array.from({ length: linhas }, (_, i) => (
        <div key={i} class="cartao esqueleto-cartao">
          <span class="esqueleto" style={{ width: 56, height: 56 }} />
          <span class="esqueleto" style={{ flex: 1, height: 16 }} />
        </div>
      ))}
    </div>
  );
}

export function FotoProduto({ arquivo, nome, tamanho = 56 }: { arquivo: string | null; nome: string; tamanho?: number }) {
  if (!arquivo) {
    return (
      <span class="foto-produto sem-foto" style={{ width: tamanho, height: tamanho }} title="Sem foto">
        <ImageOff size={20} aria-hidden />
      </span>
    );
  }
  return <img class="foto-produto" src={urlFoto(arquivo)} alt={nome} width={tamanho} height={tamanho} loading="lazy" />;
}

/** Botões de escolha única (forma de pagamento, origem, categoria…). */
export function Escolhas<T extends string>({ rotulo, opcoes, valor, aoMudar }: { rotulo: string; opcoes: { valor: T; texto: string }[]; valor: T; aoMudar: (v: T) => void }) {
  return (
    <fieldset class="campo">
      <legend>{rotulo}</legend>
      <div class="atalhos escolhas">
        {opcoes.map((o) => (
          <button key={o.valor} type="button" class={valor === o.valor ? "principal" : undefined} aria-pressed={valor === o.valor} onClick={() => aoMudar(o.valor)}>
            {o.texto}
          </button>
        ))}
      </div>
    </fieldset>
  );
}

/** Escolher o mês: o atual e todo mês que teve movimento. */
export function SeletorMes({ meses, valor, aoMudar }: { meses: MesDisponivel[]; valor: string; aoMudar: (m: string) => void }) {
  return (
    <label class="seletor-mes">
      <span class="so-leitor">Mês</span>
      <select value={valor} onChange={(e) => aoMudar((e.target as HTMLSelectElement).value)}>
        {meses.map((m) => (
          <option key={m.mes} value={m.mes}>
            {m.nome.charAt(0).toUpperCase() + m.nome.slice(1)}
          </option>
        ))}
      </select>
      <ChevronDown size={18} aria-hidden />
    </label>
  );
}
