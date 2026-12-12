// Categorias do site: criar, renomear, ordenar e desativar.
import { useState } from "preact/hooks";
import { ArrowDown, ArrowUp, Check, Eye, EyeOff, Pencil, Plus, X } from "lucide-preact";
import { enviar } from "../api";
import { avisarErro, avisarSalvo } from "../avisos";
import { useDados } from "../usarDados";
import { AvisoSite } from "../componentes/AvisoSite";
import { Cabecalho, Carregando, ErroComBotao } from "../componentes/Comuns";
import type { Categoria, Mudanca } from "../../compartilhado/produtos";

export function Categorias() {
  const { dados, erro, recarregar } = useDados<Categoria[]>("/api/categorias");
  const [nova, setNova] = useState("");
  const [editando, setEditando] = useState<number | null>(null);
  const [nome, setNome] = useState("");

  async function acao(metodo: "POST" | "PATCH" | "PUT", caminho: string, corpo: unknown) {
    try {
      avisarSalvo(await enviar<Mudanca>(metodo, caminho, corpo), recarregar);
      recarregar();
      return true;
    } catch (e) {
      avisarErro(e);
      return false;
    }
  }

  function mover(i: number, passo: -1 | 1) {
    if (!dados) return;
    const ids = dados.map((c) => c.id);
    const [tirado] = ids.splice(i, 1);
    ids.splice(i + passo, 0, tirado!);
    void acao("PUT", "/api/categorias/ordem", { ids });
  }

  return (
    <>
      <Cabecalho titulo="Categorias" />
      <AvisoSite />
      <p class="linha-apoio">A ordem aqui é a ordem do filtro de categorias no site.</p>
      {erro && <ErroComBotao erro={erro} aoTentar={recarregar} />}
      {!dados && !erro && <Carregando linhas={3} />}
      {dados && (
        <>
          <ul class="lista-cartoes">
            {dados.map((c, i) => (
              <li key={c.id} class={`cartao linha-categoria${c.ativa ? "" : " inativo"}`}>
                {editando === c.id ? (
                  <form class="linha-campo" onSubmit={async (e) => { e.preventDefault(); if (await acao("PATCH", `/api/categorias/${c.id}`, { nome })) setEditando(null); }}>
                    <input aria-label={`Novo nome para ${c.nome}`} value={nome} maxLength={40} onInput={(e) => setNome((e.target as HTMLInputElement).value)} autoFocus />
                    <button type="submit" class="botao-icone claro" aria-label="Salvar nome"><Check size={18} aria-hidden /></button>
                    <button type="button" class="botao-icone claro" aria-label="Cancelar" onClick={() => setEditando(null)}><X size={18} aria-hidden /></button>
                  </form>
                ) : (
                  <>
                    <span class="info">
                      <b>{c.nome}</b>
                      <span class="apoio">
                        {c.produtos} {c.produtos === 1 ? "produto no site" : "produtos no site"}
                        {!c.ativa && " · desativada: os produtos dela saem do site"}
                      </span>
                    </span>
                    <span class="botoes-linha">
                      <button type="button" class="botao-icone claro" aria-label={`Subir ${c.nome}`} disabled={i === 0} onClick={() => mover(i, -1)}><ArrowUp size={18} aria-hidden /></button>
                      <button type="button" class="botao-icone claro" aria-label={`Descer ${c.nome}`} disabled={i === dados.length - 1} onClick={() => mover(i, 1)}><ArrowDown size={18} aria-hidden /></button>
                      <button type="button" class="botao-icone claro" aria-label={`Renomear ${c.nome}`} onClick={() => { setNome(c.nome); setEditando(c.id); }}><Pencil size={18} aria-hidden /></button>
                      <button type="button" class="botao-icone claro" aria-label={c.ativa ? `Desativar ${c.nome}` : `Ativar ${c.nome}`} onClick={() => acao("PATCH", `/api/categorias/${c.id}`, { ativa: !c.ativa })}>
                        {c.ativa ? <EyeOff size={18} aria-hidden /> : <Eye size={18} aria-hidden />}
                      </button>
                    </span>
                  </>
                )}
              </li>
            ))}
          </ul>
          <form class="cartao linha-campo" onSubmit={async (e) => { e.preventDefault(); if (await acao("POST", "/api/categorias", { nome: nova })) setNova(""); }}>
            <input aria-label="Nome da nova categoria" placeholder="Nova categoria" value={nova} maxLength={40} onInput={(e) => setNova((e.target as HTMLInputElement).value)} />
            <button type="submit" class="botao" disabled={nova.trim().length < 2}><Plus size={18} aria-hidden /> Criar</button>
          </form>
        </>
      )}
    </>
  );
}
