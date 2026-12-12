// Site da loja: o que a cliente vê no site, mudado daqui, sem mexer em código.
import { useEffect, useState } from "preact/hooks";
import { CirclePause, CirclePlay, Eye, EyeOff, Megaphone, MessageSquareQuote, Plus, ShieldCheck, Store } from "lucide-preact";
import { enviar } from "../api";
import { avisarErro, avisarSalvo } from "../avisos";
import { useDados } from "../usarDados";
import { AvisoSite } from "../componentes/AvisoSite";
import { Cabecalho, Carregando, ErroComBotao } from "../componentes/Comuns";
import type { Mudanca } from "../../compartilhado/produtos";

interface Depoimento {
  id: number;
  nome: string;
  texto: string;
  ativo: number;
  exemplo: number;
}

interface DadosSite {
  pausada: boolean;
  mensagemPausa: string;
  aviso: { texto: string; ate: string | null } | null;
  loja: { endereco: string; email: string; tipo: string };
  cartaoOnlineAcrescimo: number;
  atacadoMinimo: number;
  whatsapp: string;
  demonstracao: boolean;
  depoimentos: Depoimento[];
}

/** "2026-12-20T23:59:00-03:00" → "2026-12-20T23:59" (campo de data e hora de Belém). */
const paraCampo = (iso: string | null) => (iso ? iso.slice(0, 16) : "");
/** "2026-12-20T23:59" → "2026-12-20T23:59:00-03:00". */
const doCampo = (valor: string) => (valor ? `${valor}:00-03:00` : null);
const legivel = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)} às ${iso.slice(11, 16)}`;
const pareceExemplo = (t: string) => /exemplo/i.test(t);

function Secao({ id, icone: Icone, titulo, children }: { id: string; icone: typeof Store; titulo: string; children: preact.ComponentChildren }) {
  return (
    <section class="cartao secao-site" id={id} aria-labelledby={`${id}-titulo`}>
      <h2 class="titulo-cartao" id={`${id}-titulo`}>
        <Icone size={22} aria-hidden /> {titulo}
      </h2>
      {children}
    </section>
  );
}

export function Site() {
  const { dados, erro, recarregar } = useDados<DadosSite>("/api/site");

  async function salvar(corpo: Record<string, unknown>) {
    try {
      avisarSalvo(await enviar<Mudanca>("PATCH", "/api/site", corpo), recarregar);
      recarregar();
      return true;
    } catch (e) {
      avisarErro(e);
      return false;
    }
  }

  return (
    <>
      <Cabecalho titulo="Site da loja" />
      <AvisoSite />
      {erro && <ErroComBotao erro={erro} aoTentar={recarregar} />}
      {!dados && !erro && <Carregando linhas={3} />}
      {dados && <Formularios dados={dados} salvar={salvar} recarregar={recarregar} />}
    </>
  );
}

function Formularios({ dados, salvar, recarregar }: { dados: DadosSite; salvar: (c: Record<string, unknown>) => Promise<boolean>; recarregar: () => void }) {
  const [mensagemPausa, setMensagemPausa] = useState(dados.mensagemPausa);
  const [avisoTexto, setAvisoTexto] = useState(dados.aviso?.texto ?? "");
  const [avisoAte, setAvisoAte] = useState(paraCampo(dados.aviso?.ate ?? null));
  const [loja, setLoja] = useState({ ...dados.loja, whatsapp: dados.whatsapp });
  const [vendas, setVendas] = useState({ atacado: String(dados.atacadoMinimo), cartao: String(dados.cartaoOnlineAcrescimo).replace(".", ",") });
  const [novo, setNovo] = useState({ nome: "", texto: "" });

  useEffect(() => {
    setMensagemPausa(dados.mensagemPausa);
    setAvisoTexto(dados.aviso?.texto ?? "");
    setAvisoAte(paraCampo(dados.aviso?.ate ?? null));
    setLoja({ ...dados.loja, whatsapp: dados.whatsapp });
    setVendas({ atacado: String(dados.atacadoMinimo), cartao: String(dados.cartaoOnlineAcrescimo).replace(".", ",") });
  }, [dados]);

  async function depoimento(metodo: "POST" | "PATCH", caminho: string, corpo: unknown) {
    try {
      avisarSalvo(await enviar<Mudanca>(metodo, caminho, corpo), recarregar);
      recarregar();
      return true;
    } catch (e) {
      avisarErro(e);
      return false;
    }
  }

  const avisoVencido = dados.aviso?.ate ? new Date(dados.aviso.ate) < new Date() : false;
  const reais = dados.depoimentos.filter((d) => !d.exemplo && d.ativo).length;
  const enderecoReal = dados.loja.endereco.trim() !== "" && !pareceExemplo(dados.loja.endereco);

  return (
    <>
      <Secao id="pausa" icone={dados.pausada ? CirclePause : Store} titulo={dados.pausada ? "A loja está pausada" : "A loja está aberta"}>
        <p class={`situacao-site ${dados.pausada ? "problema" : "bom"}`}>
          {dados.pausada
            ? "O site mostra uma faixa e não aceita compras nem pedidos pelo WhatsApp."
            : "O site está vendendo normalmente. Pause em férias, feriados ou quando precisar parar."}
        </p>
        <div class="campo">
          <label for="mensagem-pausa">Mensagem para as clientes enquanto estiver pausada</label>
          <input id="mensagem-pausa" value={mensagemPausa} maxLength={160} placeholder="Voltamos segunda-feira!" onInput={(e) => setMensagemPausa((e.target as HTMLInputElement).value)} />
        </div>
        <button
          type="button"
          class={`botao botao-grande ${dados.pausada ? "" : "perigo"}`}
          onClick={() => salvar({ pausada: !dados.pausada, mensagemPausa })}
        >
          {dados.pausada ? <CirclePlay size={22} aria-hidden /> : <CirclePause size={22} aria-hidden />}
          {dados.pausada ? "Reabrir a loja" : "Pausar a loja"}
        </button>
      </Secao>

      <Secao id="aviso-topo" icone={Megaphone} titulo="Aviso no topo do site">
        <p class="linha-apoio">
          {dados.aviso
            ? avisoVencido
              ? "O aviso já passou da data e não aparece mais no site."
              : `No ar${dados.aviso.ate ? ` até ${legivel(dados.aviso.ate)}` : ", sem data para acabar"}: "${dados.aviso.texto}"`
            : "Nenhum aviso no site agora."}
        </p>
        <form
          class="grade-campos"
          onSubmit={(e) => {
            e.preventDefault();
            void salvar({ aviso: { texto: avisoTexto, ate: doCampo(avisoAte) } });
          }}
        >
          <div class="campo">
            <label for="aviso-texto">Texto do aviso</label>
            <input id="aviso-texto" value={avisoTexto} maxLength={120} placeholder="Frete grátis hoje em Belém!" onInput={(e) => setAvisoTexto((e.target as HTMLInputElement).value)} />
          </div>
          <div class="campo">
            <label for="aviso-ate">Mostrar até (opcional, horário de Belém)</label>
            <input id="aviso-ate" type="datetime-local" value={avisoAte} onInput={(e) => setAvisoAte((e.target as HTMLInputElement).value)} />
          </div>
          <div class="linha-acoes">
            <button type="submit" class="botao" disabled={avisoTexto.trim().length < 3}>Salvar aviso</button>
            {dados.aviso && (
              <button type="button" class="botao contorno" onClick={() => salvar({ aviso: null })}>Tirar aviso</button>
            )}
          </div>
        </form>
      </Secao>

      <Secao id="dados-loja" icone={Store} titulo="Dados da loja no site">
        <form
          class="grade-campos"
          onSubmit={(e) => {
            e.preventDefault();
            void salvar({ loja: { endereco: loja.endereco, email: loja.email, tipo: loja.tipo }, whatsapp: loja.whatsapp.replace(/\D/g, "") });
          }}
        >
          <div class="campo">
            <label for="endereco">Endereço</label>
            <input id="endereco" value={loja.endereco} maxLength={160} onInput={(e) => setLoja({ ...loja, endereco: (e.target as HTMLInputElement).value })} />
            {pareceExemplo(loja.endereco) && <span class="ajuda aviso-campo">Este é o endereço de exemplo da demonstração. Troque pelo real.</span>}
          </div>
          <div class="campo">
            <label for="email">E-mail (opcional)</label>
            <input id="email" type="email" value={loja.email} maxLength={120} onInput={(e) => setLoja({ ...loja, email: (e.target as HTMLInputElement).value })} />
            {pareceExemplo(loja.email) || loja.email === "contato@santanafit.com.br" ? (
              <span class="ajuda">Confirme se este e-mail existe; se não, deixe em branco.</span>
            ) : null}
          </div>
          <div class="campo">
            <label for="tipo">Sobre a loja (uma linha)</label>
            <input id="tipo" value={loja.tipo} maxLength={120} onInput={(e) => setLoja({ ...loja, tipo: (e.target as HTMLInputElement).value })} />
          </div>
          <div class="campo">
            <label for="whatsapp">WhatsApp do site</label>
            <input id="whatsapp" inputMode="numeric" value={loja.whatsapp} onInput={(e) => setLoja({ ...loja, whatsapp: (e.target as HTMLInputElement).value })} />
            <span class="ajuda">55 + DDD + número, só dígitos. É para onde vão os pedidos do site.</span>
          </div>
          <p class="ajuda">Os horários de funcionamento ainda ficam escritos nas páginas do site.</p>
          <div class="linha-acoes">
            <button type="submit" class="botao">Salvar dados</button>
          </div>
        </form>
      </Secao>

      <Secao id="regras" icone={ShieldCheck} titulo="Regras de venda do site">
        <form
          class="grade-campos"
          onSubmit={(e) => {
            e.preventDefault();
            const atacado = Number(vendas.atacado);
            const cartao = Number(vendas.cartao.replace(",", "."));
            if (!Number.isInteger(atacado) || Number.isNaN(cartao)) return avisarErro(new Error("Confira os números: peças inteiras e percentual como 4,4."));
            void salvar({ atacadoMinimo: atacado, cartaoOnlineAcrescimo: cartao });
          }}
        >
          <div class="dupla">
            <div class="campo">
              <label for="atacado">Atacado a partir de (peças)</label>
              <input id="atacado" inputMode="numeric" value={vendas.atacado} onInput={(e) => setVendas({ ...vendas, atacado: (e.target as HTMLInputElement).value })} />
            </div>
            <div class="campo">
              <label for="cartao">Cartão pelo site (+%)</label>
              <input id="cartao" inputMode="decimal" value={vendas.cartao} onInput={(e) => setVendas({ ...vendas, cartao: (e.target as HTMLInputElement).value })} />
            </div>
          </div>
          <p class="ajuda">O acréscimo do cartão cobre a taxa da InfinitePay. O Pix fica no preço normal.</p>
          <div class="linha-acoes">
            <button type="submit" class="botao">Salvar regras</button>
          </div>
        </form>
      </Secao>

      <Secao id="depoimentos" icone={MessageSquareQuote} titulo="Depoimentos">
        <ul class="lista-depoimentos">
          {dados.depoimentos.map((d) => (
            <li key={d.id} class={d.ativo ? "" : "inativo"}>
              <blockquote>“{d.texto}”</blockquote>
              <div class="pe-depoimento">
                <b>{d.nome}</b>
                {d.exemplo === 1 && <span class="selo sem_contagem">exemplo</span>}
                <button type="button" class="link" onClick={() => depoimento("PATCH", `/api/depoimentos/${d.id}`, { ativo: !d.ativo })}>
                  {d.ativo ? <EyeOff size={14} aria-hidden /> : <Eye size={14} aria-hidden />} {d.ativo ? "esconder" : "mostrar"}
                </button>
              </div>
            </li>
          ))}
        </ul>
        <form
          class="grade-campos novo-depoimento"
          onSubmit={async (e) => {
            e.preventDefault();
            if (await depoimento("POST", "/api/depoimentos", novo)) setNovo({ nome: "", texto: "" });
          }}
        >
          <div class="campo">
            <label for="dep-texto">Novo depoimento (de uma cliente de verdade)</label>
            <textarea id="dep-texto" rows={3} maxLength={300} value={novo.texto} onInput={(e) => setNovo({ ...novo, texto: (e.target as HTMLTextAreaElement).value })} />
          </div>
          <div class="linha-campo">
            <input aria-label="Nome da cliente" placeholder="Nome da cliente" maxLength={40} value={novo.nome} onInput={(e) => setNovo({ ...novo, nome: (e.target as HTMLInputElement).value })} />
            <button type="submit" class="botao" disabled={novo.nome.trim().length < 2 || novo.texto.trim().length < 10}>
              <Plus size={18} aria-hidden /> Adicionar
            </button>
          </div>
        </form>
      </Secao>

      <Secao id="demonstracao" icone={ShieldCheck} titulo={dados.demonstracao ? "Modo demonstração: ligado" : "Modo demonstração: desligado"}>
        {dados.demonstracao ? (
          <>
            <p class="linha-apoio">O site mostra uma faixa avisando que endereço, e-mail e depoimentos são exemplos. Para desligar:</p>
            <ul class="checklist">
              <li class={enderecoReal ? "ok" : ""}>{enderecoReal ? "✓" : "○"} Endereço real da loja salvo</li>
              <li class={reais > 0 ? "ok" : ""}>{reais > 0 ? "✓" : "○"} {reais} {reais === 1 ? "depoimento real" : "depoimentos reais"} (opcional; os de exemplo saem do site)</li>
            </ul>
            <button type="button" class="botao" disabled={!enderecoReal} onClick={() => salvar({ demonstracao: false })}>
              Desligar a demonstração
            </button>
          </>
        ) : (
          <>
            <p class="linha-apoio">O site mostra o endereço, o e-mail e os depoimentos reais, sem a faixa de demonstração.</p>
            <button type="button" class="botao contorno" onClick={() => salvar({ demonstracao: true })}>Ligar a demonstração de novo</button>
          </>
        )}
      </Secao>
    </>
  );
}
