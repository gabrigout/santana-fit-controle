// Promoções: criar, pausar e acompanhar. Valem na venda do painel e (quando o site ler) no checkout.
import { useState } from "preact/hooks";
import { ArrowLeft, Plus, Tag } from "lucide-preact";
import { enviar } from "../api";
import { avisarErro, avisarSalvo } from "../avisos";
import { useDados } from "../usarDados";
import { link } from "../navegacao";
import { Cabecalho, Carregando, ErroComBotao } from "../componentes/Comuns";
import { EstadoVazio } from "../componentes/EstadoVazio";
import { diaEMes } from "../../compartilhado/datas";
import { centavosParaTexto, paraCentavos, type Mudanca } from "../../compartilhado/produtos";
import { NOME_ALVO, NOME_TIPO, resumoDaPromocao, type AlvoPromocao, type Promocao, type SituacaoPromocao, type TipoPromocao } from "../../compartilhado/promocoes";

interface Dados {
  hoje: string;
  promocoes: (Promocao & { situacao: SituacaoPromocao })[];
  opcoes: { produtos: { id: string; nome: string }[]; categorias: string[]; regioes: string[]; bairros: string[] };
}

const NOME_SITUACAO: Record<SituacaoPromocao, string> = { no_ar: "No ar", agendada: "Agendada", encerrada: "Encerrada", pausada: "Pausada" };

async function enviarComAviso(metodo: "POST" | "PATCH", caminho: string, corpo: unknown, recarregar: () => void) {
  try {
    avisarSalvo(await enviar<Mudanca>(metodo, caminho, corpo), recarregar);
    recarregar();
    return true;
  } catch (e) {
    avisarErro(e);
    return false;
  }
}

export function Promocoes() {
  const { dados, erro, recarregar } = useDados<Dados>("/api/promocoes");
  return (
    <>
      <a class="voltar" href={link("/configuracoes")}>
        <ArrowLeft size={18} aria-hidden /> Configurações
      </a>
      <Cabecalho titulo="Promoções" />
      {erro && <ErroComBotao erro={erro} aoTentar={recarregar} />}
      {!dados && !erro && <Carregando linhas={3} />}
      {dados && (
        <>
          <NovaPromocao dados={dados} recarregar={recarregar} />
          <section class="cartao secao-site" aria-labelledby="lista-promo">
            <h2 class="titulo-cartao" id="lista-promo">
              <Tag size={22} aria-hidden /> Suas promoções
            </h2>
            {dados.promocoes.length === 0 ? (
              <EstadoVazio icone={Tag}>Nenhuma promoção ainda. Crie a primeira acima.</EstadoVazio>
            ) : (
              <ul class="lista-bairros">
                {dados.promocoes.map((p) => (
                  <li key={p.id} class={`linha-bairro linha-promocao ${p.situacao === "no_ar" ? "" : "desligado"}`}>
                    <div class="bairro-nome">
                      <strong>
                        {p.nome} <span class={`selo ${p.situacao === "no_ar" ? "no-ar" : ""}`}>{NOME_SITUACAO[p.situacao]}</span>
                      </strong>
                      <small>
                        {resumoDaPromocao(p)} · {p.alvo_tipo === "tudo" ? "toda a loja" : `${NOME_ALVO[p.alvo_tipo].toLowerCase()}: ${nomeDoAlvo(p, dados)}`} · {diaEMes(p.inicio)} a {diaEMes(p.fim)}
                      </small>
                    </div>
                    {p.situacao !== "encerrada" && (
                      <div class="bairro-acoes">
                        <button type="button" class="botao pequeno contorno" onClick={() => void enviarComAviso("PATCH", `/api/promocoes/${p.id}`, { ativa: !p.ativa }, recarregar)}>
                          {p.ativa ? "Pausar" : "Ligar"}
                        </button>
                      </div>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </section>
        </>
      )}
    </>
  );
}

const nomeDoAlvo = (p: Promocao, d: Dados) => (p.alvo_tipo === "produto" ? (d.opcoes.produtos.find((x) => x.id === p.alvo)?.nome ?? p.alvo) : p.alvo);

function NovaPromocao({ dados, recarregar }: { dados: Dados; recarregar: () => void }) {
  const vazio = { nome: "", tipo: "percentual" as TipoPromocao, alvo_tipo: "tudo" as AlvoPromocao, alvo: "", valor: "", inicio: dados.hoje, fim: dados.hoje };
  const [f, setF] = useState(vazio);
  const campo = (k: keyof typeof vazio) => (e: Event) => setF({ ...f, [k]: (e.target as HTMLInputElement).value });
  const opcoesAlvo: { valor: string; texto: string }[] =
    f.alvo_tipo === "produto"
      ? dados.opcoes.produtos.map((p) => ({ valor: p.id, texto: p.nome }))
      : f.alvo_tipo === "categoria"
        ? dados.opcoes.categorias.map((c) => ({ valor: c, texto: c }))
        : f.alvo_tipo === "regiao"
          ? dados.opcoes.regioes.map((r) => ({ valor: r, texto: r }))
          : f.alvo_tipo === "bairro"
            ? dados.opcoes.bairros.map((b) => ({ valor: b, texto: b }))
            : [];

  async function criar(e: Event) {
    e.preventDefault();
    let valor = 0;
    if (f.tipo === "percentual") {
      const n = Number(f.valor.replace(",", "."));
      if (!Number.isFinite(n) || n <= 0) return avisarErro(new Error("Escreva a porcentagem (ex.: 10)."));
      valor = Math.round(n * 100);
    } else if (f.tipo === "valor") {
      const c = paraCentavos(f.valor);
      if (c === null) return avisarErro(new Error("Escreva o valor do desconto (ex.: 15,00)."));
      valor = c;
    }
    const ok = await enviarComAviso("POST", "/api/promocoes", { nome: f.nome, tipo: f.tipo, alvo_tipo: f.alvo_tipo, alvo: f.alvo_tipo === "tudo" ? null : f.alvo || null, valor, inicio: f.inicio, fim: f.fim }, recarregar);
    if (ok) setF({ ...vazio });
  }

  return (
    <section class="cartao secao-site" aria-labelledby="nova-promo">
      <h2 class="titulo-cartao" id="nova-promo">
        <Plus size={22} aria-hidden /> Nova promoção
      </h2>
      <form class="grade-campos" onSubmit={criar}>
        <div class="campo">
          <label for="pr-nome">Nome</label>
          <input id="pr-nome" value={f.nome} maxLength={60} placeholder="Semana do conjunto" onInput={campo("nome")} />
        </div>
        <div class="grade-dupla">
          <div class="campo">
            <label for="pr-tipo">O que ela dá</label>
            <select id="pr-tipo" value={f.tipo} onChange={campo("tipo")}>
              {(Object.keys(NOME_TIPO) as TipoPromocao[]).map((t) => (
                <option key={t} value={t}>{NOME_TIPO[t]}</option>
              ))}
            </select>
          </div>
          {f.tipo !== "frete_gratis" && (
            <div class="campo">
              <label for="pr-valor">{f.tipo === "percentual" ? "Porcentagem (%)" : "Desconto (R$)"}</label>
              <input id="pr-valor" inputMode="decimal" value={f.valor} placeholder={f.tipo === "percentual" ? "10" : centavosParaTexto(1500)} onInput={campo("valor")} />
            </div>
          )}
        </div>
        <div class="grade-dupla">
          <div class="campo">
            <label for="pr-alvo-tipo">Vale para</label>
            <select id="pr-alvo-tipo" value={f.alvo_tipo} onChange={(e) => setF({ ...f, alvo_tipo: (e.target as HTMLSelectElement).value as AlvoPromocao, alvo: "" })}>
              {(Object.keys(NOME_ALVO) as AlvoPromocao[]).map((a) => (
                <option key={a} value={a}>{NOME_ALVO[a]}</option>
              ))}
            </select>
          </div>
          {f.alvo_tipo !== "tudo" && (
            <div class="campo">
              <label for="pr-alvo">Qual</label>
              <select id="pr-alvo" value={f.alvo} onChange={campo("alvo")}>
                <option value="">Escolha…</option>
                {opcoesAlvo.map((o) => (
                  <option key={o.valor} value={o.valor}>{o.texto}</option>
                ))}
              </select>
            </div>
          )}
        </div>
        <div class="grade-dupla">
          <div class="campo">
            <label for="pr-inicio">Começa em</label>
            <input id="pr-inicio" type="date" value={f.inicio} onInput={campo("inicio")} />
          </div>
          <div class="campo">
            <label for="pr-fim">Termina em (inclusive)</label>
            <input id="pr-fim" type="date" value={f.fim} min={f.inicio} onInput={campo("fim")} />
          </div>
        </div>
        <button class="botao preto" type="submit">Criar promoção</button>
      </form>
    </section>
  );
}
