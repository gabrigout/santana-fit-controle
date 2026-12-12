// Clientes: busca rápida, quem compra no atacado, quem sumiu (60 dias sem comprar).
import { useEffect, useMemo, useState } from "preact/hooks";
import { ChevronRight, Search, Users } from "lucide-preact";
import { buscar, mensagemDeErro } from "../api";
import { link } from "../navegacao";
import { Cabecalho, Carregando, ErroComBotao } from "../componentes/Comuns";
import { EstadoVazio } from "../componentes/EstadoVazio";
import { formatarReal } from "../../compartilhado/dinheiro";
import { hojeBelem } from "../../compartilhado/datas";
import { formatarWhatsapp } from "../../compartilhado/venda";
import type { Cliente } from "../../compartilhado/pedidos";

export function diasSemComprar(ultima: string | null): number | null {
  if (!ultima) return null;
  return Math.round((Date.parse(hojeBelem()) - Date.parse(ultima)) / 86_400_000);
}

export function Clientes() {
  const [busca, setBusca] = useState("");
  const [filtro, setFiltro] = useState<"todas" | "atacado" | "sumidas">("todas");
  const [lista, setLista] = useState<Cliente[] | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [versao, setVersao] = useState(0);

  useEffect(() => {
    const t = setTimeout(() => {
      buscar<Cliente[]>(`/api/clientes${busca.trim() ? `?busca=${encodeURIComponent(busca.trim())}` : ""}`)
        .then((l) => { setLista(l); setErro(null); })
        .catch((e) => setErro(mensagemDeErro(e)));
    }, busca ? 250 : 0);
    return () => clearTimeout(t);
  }, [busca, versao]);

  const visiveis = useMemo(
    () => (lista ?? []).filter((c) => filtro === "todas" || (filtro === "atacado" ? c.atacado > 0 : (diasSemComprar(c.ultima_compra) ?? 0) >= 60)),
    [lista, filtro],
  );

  return (
    <>
      <Cabecalho titulo="Clientes" />
      <div class="barra-filtros">
        <label class="campo-busca">
          <Search size={18} aria-hidden />
          <span class="so-leitor">Buscar cliente</span>
          <input type="search" placeholder="Nome ou WhatsApp" value={busca} onInput={(e) => setBusca((e.target as HTMLInputElement).value)} />
        </label>
        <div class="atalhos" role="group" aria-label="Filtrar clientes">
          {([["todas", "Todas"], ["atacado", "Compram no atacado"], ["sumidas", "Sem comprar há 60 dias"]] as const).map(([v, t]) => (
            <button key={v} type="button" class={filtro === v ? "principal" : undefined} aria-pressed={filtro === v} onClick={() => setFiltro(v)}>{t}</button>
          ))}
        </div>
      </div>
      {erro && <ErroComBotao erro={erro} aoTentar={() => setVersao(versao + 1)} />}
      {!lista && !erro && <Carregando />}
      {lista && visiveis.length === 0 && (
        <div class="cartao"><EstadoVazio icone={Users}>{busca ? "Nenhuma cliente encontrada." : "As clientes aparecem aqui quando você lança uma venda com nome ou WhatsApp."}</EstadoVazio></div>
      )}
      <ul class="lista-cartoes">
        {visiveis.map((c) => {
          const dias = diasSemComprar(c.ultima_compra);
          return (
            <li key={c.id}>
              <a class="cartao linha-produto" href={link(`/clientes/${c.id}`)}>
                <span class="inicial-cliente" aria-hidden="true">{c.nome.charAt(0).toUpperCase()}</span>
                <span class="info">
                  <b>{c.nome}</b>
                  <span class="apoio">{[c.whatsapp && formatarWhatsapp(c.whatsapp), c.bairro].filter(Boolean).join(" · ") || "sem contato"}</span>
                  <span class="apoio numero">
                    {c.pedidos} {c.pedidos === 1 ? "compra" : "compras"} · {formatarReal(c.total_centavos)}
                    {dias !== null && ` · última há ${dias} ${dias === 1 ? "dia" : "dias"}`}
                  </span>
                </span>
                {c.atacado > 0 && <span class="selo ok">atacado</span>}
                {dias !== null && dias >= 60 && <span class="selo acabando">sumida</span>}
                <ChevronRight size={18} aria-hidden class="seta" />
              </a>
            </li>
          );
        })}
      </ul>
    </>
  );
}
