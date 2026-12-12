// Configurações: frete por bairro, regra do frete e equipe. Tudo com "Desfazer".
import { useEffect, useMemo, useState } from "preact/hooks";
import { ArrowLeft, ChevronRight, Globe, MapPinned, Route, Tag, UserPlus, Users, Wallet } from "lucide-preact";
import { enviar } from "../api";
import { avisarErro, avisarSalvo } from "../avisos";
import { useDados } from "../usarDados";
import { link } from "../navegacao";
import { Cabecalho, Carregando, ErroComBotao } from "../componentes/Comuns";
import { EstadoVazio } from "../componentes/EstadoVazio";
import { formatarReal } from "../../compartilhado/dinheiro";
import { centavosParaTexto, paraCentavos, type Mudanca } from "../../compartilhado/produtos";

// ---------- Início das configurações ----------

const ATALHOS = [
  { caminho: "/configuracoes/frete", icone: MapPinned, titulo: "Frete", texto: "Preço por bairro e a regra de cálculo" },
  { caminho: "/configuracoes/promocoes", icone: Tag, titulo: "Promoções", texto: "Descontos e frete grátis por período" },
  { caminho: "/configuracoes/equipe", icone: Users, titulo: "Equipe", texto: "Quem pode entrar no painel" },
  { caminho: "/site", icone: Globe, titulo: "Site da loja", texto: "Pausar, aviso, atacado, acréscimo do cartão" },
  { caminho: "/financeiro", icone: Wallet, titulo: "Taxas da maquininha", texto: "Pix, débito e crédito, em Financeiro" },
];

export function Configuracoes() {
  return (
    <>
      <Cabecalho titulo="Configurações" />
      <ul class="lista-config" aria-label="O que configurar">
        {ATALHOS.map((a) => (
          <li key={a.caminho}>
            <a href={link(a.caminho)} class="cartao linha-config">
              <a.icone size={24} aria-hidden />
              <span>
                <strong>{a.titulo}</strong>
                <small>{a.texto}</small>
              </span>
              <ChevronRight size={20} aria-hidden />
            </a>
          </li>
        ))}
      </ul>
    </>
  );
}

function Voltar() {
  return (
    <a class="voltar" href={link("/configuracoes")}>
      <ArrowLeft size={18} aria-hidden /> Configurações
    </a>
  );
}

async function salvarComAviso(metodo: "PUT" | "PATCH" | "POST", caminho: string, corpo: unknown, recarregar: () => void) {
  try {
    avisarSalvo(await enviar<Mudanca>(metodo, caminho, corpo), recarregar);
    recarregar();
    return true;
  } catch (e) {
    avisarErro(e);
    return false;
  }
}

// ---------- Frete ----------

interface Regra {
  gratis_ate_m: number;
  ate_1km_centavos: number;
  faixas: { ate_km: number | null; por_km_centavos: number }[];
  a_combinar: string[];
}
interface Bairro {
  id: number;
  nome: string;
  regiao: string;
  cidade: string;
  km: number | null;
  frete_centavos: number | null;
  ativo: number;
}
interface DadosFrete {
  regra: Regra;
  texto: string;
  bairros: Bairro[];
}

export function Frete() {
  const { dados, erro, recarregar } = useDados<DadosFrete>("/api/frete");
  return (
    <>
      <Voltar />
      <Cabecalho titulo="Frete" />
      {erro && <ErroComBotao erro={erro} aoTentar={recarregar} />}
      {!dados && !erro && <Carregando linhas={4} />}
      {dados && (
        <>
          <RegraDoFrete dados={dados} recarregar={recarregar} />
          <BairrosDoFrete bairros={dados.bairros} recarregar={recarregar} />
        </>
      )}
    </>
  );
}

function RegraDoFrete({ dados, recarregar }: { dados: DadosFrete; recarregar: () => void }) {
  const { regra } = dados;
  const [gratis, setGratis] = useState(String(regra.gratis_ate_m));
  const [primeiroKm, setPrimeiroKm] = useState(centavosParaTexto(regra.ate_1km_centavos));
  const [faixas, setFaixas] = useState(regra.faixas.map((f) => ({ ate: f.ate_km === null ? "" : String(f.ate_km), valor: centavosParaTexto(f.por_km_centavos) })));
  const [combinar, setCombinar] = useState(regra.a_combinar.join(", "));
  const [recalcular, setRecalcular] = useState(true);
  const [erroForm, setErroForm] = useState("");

  useEffect(() => {
    setGratis(String(regra.gratis_ate_m));
    setPrimeiroKm(centavosParaTexto(regra.ate_1km_centavos));
    setFaixas(regra.faixas.map((f) => ({ ate: f.ate_km === null ? "" : String(f.ate_km), valor: centavosParaTexto(f.por_km_centavos) })));
    setCombinar(regra.a_combinar.join(", "));
  }, [regra]);

  function montar(): Regra | null {
    const g = Number(gratis);
    const p = paraCentavos(primeiroKm);
    const fs = faixas.map((f, i) => ({ ate_km: i === faixas.length - 1 ? null : Number(f.ate), por_km_centavos: paraCentavos(f.valor) }));
    if (!Number.isInteger(g) || g < 0) return setErroForm("Escreva o frete grátis em metros (ex.: 500).") as never;
    if (p === null) return setErroForm("Escreva o valor até 1 km (ex.: 3,00).") as never;
    if (fs.some((f) => f.por_km_centavos === null || (f.ate_km !== null && !Number.isInteger(f.ate_km)))) {
      return setErroForm("Confira os km e os valores das faixas.") as never;
    }
    setErroForm("");
    return {
      gratis_ate_m: g,
      ate_1km_centavos: p,
      faixas: fs.map((f) => ({ ate_km: f.ate_km, por_km_centavos: f.por_km_centavos! })),
      a_combinar: combinar.split(",").map((t) => t.trim()).filter(Boolean),
    };
  }

  return (
    <section class="cartao secao-site" aria-labelledby="regra-titulo">
      <h2 class="titulo-cartao" id="regra-titulo">
        <Route size={22} aria-hidden /> Regra do frete
      </h2>
      <p class="linha-apoio">{dados.texto}</p>
      <form
        class="grade-campos"
        onSubmit={(e) => {
          e.preventDefault();
          const nova = montar();
          if (nova) void salvarComAviso("PUT", "/api/frete/regra", { regra: nova, recalcular }, recarregar);
        }}
      >
        <div class="campo">
          <label for="f-gratis">Frete grátis até (metros)</label>
          <input id="f-gratis" inputMode="numeric" value={gratis} onInput={(e) => setGratis((e.target as HTMLInputElement).value)} />
        </div>
        <div class="campo">
          <label for="f-1km">Valor de lá até 1 km (R$)</label>
          <input id="f-1km" inputMode="decimal" value={primeiroKm} onInput={(e) => setPrimeiroKm((e.target as HTMLInputElement).value)} />
        </div>
        <div class="campo">
          <label>Cada km a mais</label>
          {faixas.map((f, i) => {
            const ultima = i === faixas.length - 1;
            return (
              <div class="linha-faixa" key={i}>
                <span>{ultima ? "acima disso" : "até"}</span>
                {!ultima && (
                  <input
                    aria-label={`Faixa ${i + 1}: até quantos km`}
                    inputMode="numeric"
                    value={f.ate}
                    onInput={(e) => setFaixas(faixas.map((x, j) => (j === i ? { ...x, ate: (e.target as HTMLInputElement).value } : x)))}
                  />
                )}
                {!ultima && <span>km:</span>}
                <span>R$</span>
                <input
                  aria-label={`Faixa ${i + 1}: valor por km`}
                  inputMode="decimal"
                  value={f.valor}
                  onInput={(e) => setFaixas(faixas.map((x, j) => (j === i ? { ...x, valor: (e.target as HTMLInputElement).value } : x)))}
                />
                <span>por km</span>
              </div>
            );
          })}
        </div>
        <div class="campo">
          <label for="f-combinar">Regiões “a combinar” (separe por vírgula)</label>
          <input id="f-combinar" value={combinar} placeholder="Mosqueiro" onInput={(e) => setCombinar((e.target as HTMLInputElement).value)} />
        </div>
        <label class="marcar">
          <input type="checkbox" checked={recalcular} onChange={(e) => setRecalcular((e.target as HTMLInputElement).checked)} />
          <span>Recalcular o preço de todos os bairros por esta regra (preços ajustados à mão voltam ao calculado)</span>
        </label>
        {erroForm && <p class="erro-form" role="alert">{erroForm}</p>}
        <button class="botao preto" type="submit">Salvar regra</button>
      </form>
    </section>
  );
}

function BairrosDoFrete({ bairros, recarregar }: { bairros: Bairro[]; recarregar: () => void }) {
  const [busca, setBusca] = useState("");
  const [regiao, setRegiao] = useState("");
  const regioes = useMemo(() => [...new Set(bairros.map((b) => b.regiao))], [bairros]);
  const lista = useMemo(() => {
    const t = busca.trim().toLowerCase();
    return bairros.filter((b) => (!regiao || b.regiao === regiao) && (!t || b.nome.toLowerCase().includes(t)));
  }, [bairros, busca, regiao]);

  return (
    <section class="cartao secao-site" aria-labelledby="bairros-titulo">
      <h2 class="titulo-cartao" id="bairros-titulo">
        <MapPinned size={22} aria-hidden /> Preço por bairro
      </h2>
      <p class="linha-apoio">O site usa estes preços no checkout. Mudou aqui, aparece no site em até 1 minuto.</p>
      <div class="filtros-bairro">
        <label class="campo-busca">
          <span class="so-leitor">Buscar bairro</span>
          <input type="search" placeholder="Buscar bairro" value={busca} onInput={(e) => setBusca((e.target as HTMLInputElement).value)} />
        </label>
        <select aria-label="Região" value={regiao} onChange={(e) => setRegiao((e.target as HTMLSelectElement).value)}>
          <option value="">Todas as regiões</option>
          {regioes.map((r) => (
            <option key={r} value={r}>{r}</option>
          ))}
        </select>
      </div>
      {lista.length === 0 ? (
        <EstadoVazio icone={MapPinned}>Nenhum bairro com esse nome.</EstadoVazio>
      ) : (
        <ul class="lista-bairros">
          {lista.map((b) => (
            <LinhaBairro key={`${b.id}-${b.frete_centavos}-${b.ativo}`} b={b} recarregar={recarregar} />
          ))}
        </ul>
      )}
    </section>
  );
}

function LinhaBairro({ b, recarregar }: { b: Bairro; recarregar: () => void }) {
  const [valor, setValor] = useState(centavosParaTexto(b.frete_centavos));
  const novo = valor.trim() === "" ? null : paraCentavos(valor);
  const invalido = valor.trim() !== "" && novo === null;
  const mudou = !invalido && novo !== b.frete_centavos;
  return (
    <li class={`linha-bairro ${b.ativo ? "" : "desligado"}`}>
      <div class="bairro-nome">
        <strong>{b.nome}</strong>
        <small>
          {b.regiao}
          {b.km !== null ? ` · ${String(b.km).replace(".", ",")} km` : ""}
          {!b.ativo ? " · fora das entregas" : b.frete_centavos === null ? " · a combinar" : b.frete_centavos === 0 ? " · grátis" : ` · ${formatarReal(b.frete_centavos)}`}
        </small>
      </div>
      <div class="bairro-acoes">
        <label class="so-leitor" for={`b-${b.id}`}>Frete de {b.nome} em reais</label>
        <input
          id={`b-${b.id}`}
          inputMode="decimal"
          placeholder="a combinar"
          aria-invalid={invalido}
          value={valor}
          onInput={(e) => setValor((e.target as HTMLInputElement).value)}
        />
        {mudou && (
          <button type="button" class="botao pequeno preto" onClick={() => void salvarComAviso("PATCH", `/api/bairros/${b.id}`, { frete_centavos: novo }, recarregar)}>
            Salvar
          </button>
        )}
        <button type="button" class="botao pequeno contorno" onClick={() => void salvarComAviso("PATCH", `/api/bairros/${b.id}`, { ativo: !b.ativo }, recarregar)}>
          {b.ativo ? "Tirar" : "Voltar"}
        </button>
      </div>
    </li>
  );
}

// ---------- Equipe ----------

interface Membro {
  email: string;
  nome: string;
  perfil: "dona" | "admin";
  ativo: number;
}

const NOME_PERFIL = { dona: "Dona", admin: "Administradora" } as const;

export function Equipe() {
  const { dados, erro, recarregar } = useDados<{ membros: Membro[]; eu: string }>("/api/equipe");
  const [f, setF] = useState({ nome: "", email: "", perfil: "admin" as Membro["perfil"] });

  return (
    <>
      <Voltar />
      <Cabecalho titulo="Equipe" />
      {erro && <ErroComBotao erro={erro} aoTentar={recarregar} />}
      {!dados && !erro && <Carregando linhas={3} />}
      {dados && (
        <>
          <section class="cartao secao-site" aria-labelledby="equipe-titulo">
            <h2 class="titulo-cartao" id="equipe-titulo">
              <Users size={22} aria-hidden /> Quem entra no painel
            </h2>
            <ul class="lista-bairros">
              {dados.membros.map((m) => (
                <li key={m.email} class={`linha-bairro ${m.ativo ? "" : "desligado"}`}>
                  <div class="bairro-nome">
                    <strong>
                      {m.nome} {m.email.toLowerCase() === dados.eu.toLowerCase() && <span class="selo">você</span>}
                    </strong>
                    <small>{m.email} · {NOME_PERFIL[m.perfil]}{m.ativo ? "" : " · sem acesso"}</small>
                  </div>
                  {m.email.toLowerCase() !== dados.eu.toLowerCase() && (
                    <div class="bairro-acoes">
                      <button
                        type="button"
                        class="botao pequeno contorno"
                        onClick={() => void salvarComAviso("PATCH", `/api/equipe/${encodeURIComponent(m.email)}`, { ativo: !m.ativo }, recarregar)}
                      >
                        {m.ativo ? "Tirar acesso" : "Devolver acesso"}
                      </button>
                    </div>
                  )}
                </li>
              ))}
            </ul>
          </section>
          <section class="cartao secao-site" aria-labelledby="nova-pessoa">
            <h2 class="titulo-cartao" id="nova-pessoa">
              <UserPlus size={22} aria-hidden /> Adicionar pessoa
            </h2>
            <p class="linha-apoio">
              Depois de adicionar aqui, libere o <strong>mesmo e-mail</strong> na política “Equipe da loja” do Cloudflare Access. Sem isso a pessoa nem chega ao painel.
            </p>
            <form
              class="grade-campos"
              onSubmit={async (e) => {
                e.preventDefault();
                if (await salvarComAviso("POST", "/api/equipe", f, recarregar)) setF({ nome: "", email: "", perfil: "admin" });
              }}
            >
              <div class="campo">
                <label for="eq-nome">Nome</label>
                <input id="eq-nome" value={f.nome} onInput={(e) => setF({ ...f, nome: (e.target as HTMLInputElement).value })} />
              </div>
              <div class="campo">
                <label for="eq-email">E-mail</label>
                <input id="eq-email" type="email" inputMode="email" autocomplete="off" value={f.email} onInput={(e) => setF({ ...f, email: (e.target as HTMLInputElement).value })} />
              </div>
              <div class="campo">
                <label for="eq-perfil">Perfil</label>
                <select id="eq-perfil" value={f.perfil} onChange={(e) => setF({ ...f, perfil: (e.target as HTMLSelectElement).value as Membro["perfil"] })}>
                  <option value="admin">Administradora</option>
                  <option value="dona">Dona</option>
                </select>
              </div>
              <button class="botao preto" type="submit">Adicionar à equipe</button>
            </form>
          </section>
        </>
      )}
    </>
  );
}
